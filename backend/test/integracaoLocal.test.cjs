// Executado explicitamente contra a API e o banco configurado; remove apenas os registros criados aqui.
require('dotenv').config();
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');

const base = process.env.TEST_API_URL || 'http://127.0.0.1:3001/api';
async function requisitar(path, method = 'GET', body) {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}

(async () => {
  const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT) || 3306, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  let produtoId, compraId, servicoId;
  try {
    const clientes = await requisitar('/clientes');
    assert.equal(clientes.status, 200);
    const cliente = clientes.body.find(c => c.status === 'ativo');
    assert.ok(cliente, 'É necessário um cliente ativo para testar pagamentos.');
    const nome = `Teste temporário ${Date.now()}`;
    const produto = await requisitar('/produtos', 'POST', { nome, tipo: 'teste', valor: 100, quantidade: 2 });
    assert.equal(produto.status, 201, JSON.stringify(produto.body));
    produtoId = produto.body.produto.id_produto;
    const servico = await requisitar('/servicos', 'POST', { nome, valor: 10, descricao: 'Teste temporário' });
    assert.equal(servico.status, 201, JSON.stringify(servico.body));
    servicoId = servico.body.servico.id_recurso;
    const servicos = await requisitar('/servicos');
    assert.ok(servicos.body.some(s => s.id_recurso === servicoId));
    const atualizado = await requisitar(`/servicos/${servicoId}`, 'PUT', { nome, valor: 15, descricao: 'Teste atualizado' });
    assert.equal(atualizado.status, 200, JSON.stringify(atualizado.body));
    const servicosAtualizados = await requisitar('/servicos');
    assert.equal(Number(servicosAtualizados.body.find(s => s.id_recurso === servicoId).valor), 15);
    const compra = await requisitar('/compras', 'POST', { cpfCliente: cliente.cpf, dataCompra: '2026-11-30', itens: [{ itemId: produtoId, tipo: 'produto', quantidade: 1 }] });
    assert.equal(compra.status, 201, JSON.stringify(compra.body));
    compraId = compra.body.compra.id_compra;
    assert.equal(compra.body.compra.fk_Cliente_cpf, cliente.cpf);
    const dataPagamento = new Date().toISOString().slice(0, 10);
    const dados = { tipo: 'avulso', fk_id: compraId, valor: 60, status: 'pago', dataPagamento, formaPagamento: 'pix' };
    const pagamentos = await Promise.all([requisitar('/pagamentos', 'POST', dados), requisitar('/pagamentos', 'POST', dados)]);
    assert.deepEqual(pagamentos.map(p => p.status).sort(), [201, 409]);
    const id = pagamentos.find(p => p.status === 201).body.pagamento.id_pagamento;
    const compraComPagamentoParcial = await requisitar('/compras');
    assert.equal(Number(compraComPagamentoParcial.body.find(c => c.id_compra === compraId).valor_pago), 60);
    const vinculos = await requisitar(`/pagamentos/vinculos?tipo=avulso&cpf=${encodeURIComponent(cliente.cpf)}`);
    assert.equal(Number(vinculos.body.find(v => v.id === compraId).valor), 40);
    assert.equal((await requisitar('/pagamentos', 'POST', { ...dados, valor: 41 })).status, 409);
    assert.equal((await requisitar('/pagamentos', 'POST', { ...dados, valor: 40 })).status, 201);
    const compraQuitada = await requisitar('/compras');
    assert.equal(Number(compraQuitada.body.find(c => c.id_compra === compraId).valor_pago), 100);
    assert.equal((await requisitar(`/pagamentos/avulso/${id}`, 'PUT', { valor: 61, status: 'pago', dataPagamento, formaPagamento: 'pix' })).status, 409);
    assert.equal((await requisitar(`/compras/${compraId}`, 'DELETE')).status, 409);
    const anonimos = await requisitar('/pagamentos/vinculos?tipo=avulso&semCliente=true');
    assert.equal(anonimos.status, 200);
    console.log('Integração aprovada: serviços, compra, pagamentos concorrentes, saldo, edição e proteção da compra.');
  } finally {
    if (compraId) {
      await db.execute('DELETE FROM Pagamento_avulso WHERE fk_Compra_id_compra = ?', [compraId]);
      const removida = await requisitar(`/compras/${compraId}`, 'DELETE');
      assert.equal(removida.status, 200, 'Não foi possível limpar a compra temporária.');
      const [estoque] = await db.execute('SELECT quantidade FROM Produto WHERE id_produto = ?', [produtoId]);
      assert.equal(estoque[0].quantidade, 2, 'O estoque deveria ser devolvido ao excluir a compra.');
    }
    if (produtoId) await db.execute('DELETE FROM Produto WHERE id_produto = ?', [produtoId]);
    if (servicoId) await db.execute('DELETE FROM Recurso WHERE id_recurso = ?', [servicoId]);
    await db.end();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { pool } = require('../dist/config/db');
const { criarPagamento, atualizarPagamento, PagamentoErro } = require('../dist/models/pagamentoModel');

function simularConexao(t, pago, total = '100.00') {
  let gravou = false;
  const connection = {
    beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
    execute: async (sql) => {
      if (sql.includes('SELECT fk_Compra_id_compra AS id')) return [[{ id: 1 }]];
      if (sql.includes('SELECT valor_total')) return [[{ valor_total: total }]];
      if (sql.includes('SELECT COALESCE(SUM')) return [[{ total: pago }]];
      gravou = true;
      return [{ insertId: 1, affectedRows: 1 }];
    },
  };
  t.mock.method(pool, 'getConnection', async () => connection);
  t.mock.method(pool, 'query', async () => [[{ id_pagamento: 1 }]]);
  return () => gravou;
}

const dados = { tipo: 'avulso', fk_id: 1, valor: 41, dataPagamento: '2026-12-02', formaPagamento: 'pix', status: 'pago' };

test('rejeita cadastro acima do saldo e aceita o saldo exato', async (t) => {
  const gravou = simularConexao(t, '60.00');
  await assert.rejects(criarPagamento(dados), e => e instanceof PagamentoErro && e.codigo === 'SALDO_INSUFICIENTE');
  assert.equal(gravou(), false);
  await criarPagamento({ ...dados, valor: 40 });
  assert.equal(gravou(), true);
});

test('rejeita alteração ou reativação que ultrapasse o saldo', async (t) => {
  const gravou = simularConexao(t, '60.00');
  await assert.rejects(atualizarPagamento('avulso', 2, dados), e => e instanceof PagamentoErro && e.codigo === 'SALDO_INSUFICIENTE');
  assert.equal(gravou(), false);
  await atualizarPagamento('avulso', 2, { ...dados, status: 'cancelado' });
  assert.equal(gravou(), true);
});

test('a troca de compra valida o saldo do destino antes de alterar o vínculo', async (t) => {
  const atual = {
    id: 1, cpf_pagador: '52998224725', valor: '30.00',
    data_pagamento: dados.dataPagamento, forma_pagamento: 'pix', status: 'pago',
  };
  const consultas = [];
  let saldoOcupado = '75.00';
  const connection = {
    beginTransaction: async () => {}, commit: async () => {},
    rollback: async () => {}, release: () => {},
    execute: async (sql, parametros) => {
      consultas.push({ sql, parametros });
      if (sql.includes('FROM Pagamento_avulso') && sql.includes('FOR UPDATE')) return [[atual]];
      if (sql.includes('SELECT valor_total')) return [[{ valor_total: '100.00' }]];
      if (sql.includes('SELECT COALESCE(SUM')) return [[{ total: saldoOcupado }]];
      return [{ affectedRows: 1 }];
    },
  };
  t.mock.method(pool, 'getConnection', async () => connection);
  t.mock.method(pool, 'query', async () => [[{ id_pagamento: 2 }]]);

  const alteracao = { ...dados, fk_id: 3, valor: 30 };
  const ehAtualizacao = ({ sql }) => sql.includes('UPDATE Pagamento_avulso');
  await assert.rejects(atualizarPagamento('avulso', 2, alteracao), { codigo: 'SALDO_INSUFICIENTE' });
  assert.equal(consultas.some(ehAtualizacao), false);

  saldoOcupado = '70.00';
  await atualizarPagamento('avulso', 2, alteracao);
  assert.deepEqual(consultas.find(({ sql }) => sql.includes('SELECT COALESCE(SUM')).parametros, [3, 2]);
  assert.deepEqual(consultas.find(ehAtualizacao).parametros, [3, atual.cpf_pagador, 30, dados.dataPagamento, 'pix', 'pago', 2]);

  consultas.length = 0;
  await assert.rejects(
    atualizarPagamento('avulso', 2, { ...alteracao, fk_id: 1 }),
    { codigo: 'SEM_ALTERACAO' }
  );
  assert.equal(consultas.some(ehAtualizacao), false);
});

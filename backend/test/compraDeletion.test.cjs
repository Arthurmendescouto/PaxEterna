const assert = require("node:assert/strict");
const { test } = require("node:test");
const { pool } = require("../dist/config/db");
const { removerCompra, CompraErro } = require("../dist/models/compraModel");

function simularConexao(t, temPagamentoAtivo) {
  const consultas = [];
  const connection = {
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    execute: async (sql, valores) => {
      consultas.push({ sql, valores });
      if (sql.includes("SELECT id_compra FROM Compra")) return [[{ id_compra: 4 }]];
      if (sql.includes("SELECT id_pagamento FROM Pagamento_avulso")) {
        return [temPagamentoAtivo ? [{ id_pagamento: 9 }] : []];
      }
      if (sql.includes("SELECT fk_Produto_id_produto")) {
        return [[{ id: 2, quantidade: 3 }]];
      }
      return [{ affectedRows: 1 }];
    },
  };
  t.mock.method(pool, "getConnection", async () => connection);
  return consultas;
}

test("permite remover compra que só possui pagamentos estornados", async (t) => {
  const consultas = simularConexao(t, false);

  assert.equal(await removerCompra(4), true);

  const consultaPagamento = consultas.find(({ sql }) => sql.includes("SELECT id_pagamento FROM Pagamento_avulso"));
  assert.match(consultaPagamento.sql, /status != 'cancelado'/);
  assert.ok(consultas.some(({ sql }) => sql.includes("DELETE FROM Compra")));
  assert.ok(consultas.some(({ sql, valores }) => sql.includes("UPDATE Produto") && valores[0] === 3));
});

test("impede remover compra que ainda possui pagamento ativo", async (t) => {
  const consultas = simularConexao(t, true);

  await assert.rejects(
    removerCompra(4),
    (error) => error instanceof CompraErro && error.codigo === "COMPRA_COM_PAGAMENTO"
  );
  assert.equal(consultas.some(({ sql }) => sql.includes("DELETE FROM Compra")), false);
});

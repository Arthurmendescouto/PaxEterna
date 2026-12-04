const assert = require("node:assert/strict");
const { test } = require("node:test");
const { pool } = require("../dist/config/db");
const { buscarVinculosPagamento } = require("../dist/models/pagamentoModel");

test("lista compras de qualquer cliente quando não há CPF informado", async (t) => {
  const query = t.mock.method(pool, "query", async () => [[], []]);

  await buscarVinculosPagamento("avulso", null);

  assert.match(query.mock.calls[0].arguments[0], /FROM Compra\s+ORDER BY/);
  assert.doesNotMatch(query.mock.calls[0].arguments[0], /WHERE fk_Cliente_cpf/);
  assert.deepEqual(query.mock.calls[0].arguments[1], []);
});

test("filtra compras por CPF apenas quando o filtro é informado", async (t) => {
  const query = t.mock.method(pool, "query", async () => [[], []]);

  await buscarVinculosPagamento("avulso", "52998224725");

  assert.match(query.mock.calls[0].arguments[0], /WHERE fk_Cliente_cpf = \?/);
  assert.deepEqual(query.mock.calls[0].arguments[1], ["52998224725"]);
});

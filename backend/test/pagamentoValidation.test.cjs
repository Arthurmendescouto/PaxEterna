const assert = require("node:assert/strict");
const { test } = require("node:test");
const router = require("../dist/routes/pagamentoRoutes").default;

async function cadastrarPagamento(body) {
  const camada = router.stack.find(
    ({ route }) => route?.path === "/" && route.methods.post
  );
  assert.ok(camada, "A rota POST de pagamentos deve estar registrada");

  const resposta = {};
  const res = {
    status(codigo) {
      resposta.status = codigo;
      return this;
    },
    json(corpo) {
      resposta.corpo = corpo;
      return this;
    },
  };
  await camada.route.stack[0].handle({ body }, res);
  return resposta;
}

test("rejeita CPF inválido com orientação sobre os dígitos verificadores", async () => {
  const resposta = await cadastrarPagamento({
    tipo: "avulso",
    fk_id: 1,
    cpfPagador: "111.111.111-11",
    valor: 10,
    dataPagamento: "2026-12-02",
    formaPagamento: "pix",
    status: "pago",
  });

  assert.equal(resposta.status, 400);
  assert.match(resposta.corpo.error, /11 dígitos e os dígitos verificadores/);
  assert.match(resposta.corpo.error, /deixe o campo em branco/);
});

test("rejeita o status pendente na API de pagamentos", async () => {
  const resposta = await cadastrarPagamento({
    tipo: "avulso",
    fk_id: 1,
    cpfPagador: null,
    valor: 10,
    dataPagamento: "2026-12-02",
    formaPagamento: "pix",
    status: "pendente",
  });

  assert.equal(resposta.status, 400);
  assert.equal(resposta.corpo.error, "Status inválido! Use: pago, cancelado.");
});

test("exige data válida e forma de pagamento no cadastro", async () => {
  const dados = {
    tipo: "avulso",
    fk_id: 1,
    cpfPagador: null,
    valor: 10,
    dataPagamento: "2026-12-02",
    formaPagamento: "pix",
    status: "pago",
  };

  const semData = await cadastrarPagamento({ ...dados, dataPagamento: "" });
  assert.equal(semData.status, 400);
  assert.equal(semData.corpo.error, "Preencha todos os campos obrigatórios!");

  const dataInvalida = await cadastrarPagamento({ ...dados, dataPagamento: "2026-02-31" });
  assert.equal(dataInvalida.status, 400);
  assert.equal(dataInvalida.corpo.error, "Data de pagamento inválida. Use o formato AAAA-MM-DD.");

  const semForma = await cadastrarPagamento({ ...dados, formaPagamento: "" });
  assert.equal(semForma.status, 400);
  assert.equal(semForma.corpo.error, "Preencha todos os campos obrigatórios!");
});

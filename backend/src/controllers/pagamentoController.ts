import { Request, Response } from "express";
import {
  atualizarPagamento,
  buscarPagamentoPorId,
  buscarTodosPagamentos,
  buscarVinculosPagamento as buscarVinculosNoBanco,
  criarPagamento,
  PagamentoErro,
  removerPagamento,
  type FormaPagamento,
  type StatusPagamento,
  type TipoPagamento,
} from "../models/pagamentoModel";
import { isValidCpf } from "../utils/validators";

function tipoValido(valor: unknown): valor is TipoPagamento {
  return valor === "avulso" || valor === "assinatura";
}

const FORMAS_VALIDAS: FormaPagamento[] = [
  "dinheiro",
  "cartao de credito",
  "cartao de debito",
  "pix",
  "boleto",
];

const STATUS_VALIDOS: StatusPagamento[] = ["pago", "cancelado"];

function dataPagamentoValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const data = new Date(`${valor}T00:00:00.000Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

function validarCamposPagamento(dataPagamento: unknown, formaPagamento: unknown): string | null {
  if (!dataPagamento) return "Informe a data do pagamento.";
  if (!dataPagamentoValida(dataPagamento)) {
    return "Data de pagamento inválida. Use o formato AAAA-MM-DD.";
  }
  if (!formaPagamento) return "Selecione a forma de pagamento.";
  if (
    typeof formaPagamento !== "string" ||
    !FORMAS_VALIDAS.some((forma) => forma === formaPagamento)
  ) {
    return `Forma de pagamento inválida! Use: ${FORMAS_VALIDAS.join(", ")}.`;
  }
  return null;
}

// [RF023] Exclui o lançamento após a confirmação na interface.
export async function excluirPagamento(req: Request, res: Response) {
  const { tipo } = req.params;
  const idPagamento = Number(req.params.id_pagamento);

  if (!tipoValido(tipo)) {
    return res
      .status(400)
      .json({ error: "Tipo de pagamento inválido! Use avulso ou assinatura." });
  }
  if (!Number.isSafeInteger(idPagamento) || idPagamento <= 0) {
    return res.status(400).json({ error: "ID do pagamento inválido." });
  }

  try {
    const removido = await removerPagamento(tipo, idPagamento);
    if (!removido) {
      return res.status(404).json({ error: "Nenhum resultado encontrado!" });
    }
    return res.status(200).json({ message: "Operação realizada com sucesso!" });
  } catch (error) {
    console.error("Erro ao remover pagamento:", error);
    return res.status(500).json({ message: "Erro interno do servidor." });
  }
}

// [RF024] Lista os pagamentos e aceita filtros por tipo e ID.
export async function buscarPagamentos(req: Request, res: Response) {
  const { tipo, id_pagamento } = req.query;
  if (tipo !== undefined && !tipoValido(tipo)) {
    return res
      .status(400)
      .json({ error: "Tipo de pagamento inválido! Use avulso ou assinatura." });
  }

  let idPagamento: number | undefined;
  if (id_pagamento !== undefined) {
    const id = typeof id_pagamento === "string" && /^\d+$/.test(id_pagamento)
      ? Number(id_pagamento)
      : NaN;
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID do pagamento inválido." });
    }
    idPagamento = id;
  }

  try {
    const pagamentos = await buscarTodosPagamentos(tipo, idPagamento);
    return res.status(200).json(pagamentos);
  } catch (error) {
    console.error("Erro ao buscar pagamentos:", error);
    return res.status(500).json({ message: "Erro interno do servidor." });
  }
}

export async function buscarVinculosPagamento(req: Request, res: Response) {
  const { tipo, cpf } = req.query;

  if (!tipoValido(tipo)) {
    return res
      .status(400)
      .json({ error: "Tipo de pagamento inválido! Use avulso ou assinatura." });
  }
  const cpfNormalizado = typeof cpf === "string" ? cpf.replace(/\D/g, "") : null;
  if (
    (cpf !== undefined && (typeof cpf !== "string" || !isValidCpf(cpfNormalizado ?? ""))) ||
    (tipo === "assinatura" && cpfNormalizado === null)
  ) {
    return res.status(400).json({
      error: "CPF inválido. Confira os 11 dígitos e os dígitos verificadores.",
    });
  }

  try {
    const vinculos = await buscarVinculosNoBanco(tipo, cpfNormalizado);
    return res.status(200).json(vinculos);
  } catch (error) {
    console.error("Erro ao buscar vínculos de pagamento:", error);
    return res.status(500).json({ message: "Erro interno do servidor." });
  }
}

// [RF024] Detalhes de um pagamento pelo tipo e id_pagamento.
export async function buscarPagamento(req: Request, res: Response) {
  const { tipo } = req.params;
  const idPagamento = Number(req.params.id_pagamento);

  if (!tipoValido(tipo)) {
    return res
      .status(400)
      .json({ error: "Tipo de pagamento inválido! Use avulso ou assinatura." });
  }
  if (!Number.isSafeInteger(idPagamento) || idPagamento <= 0) {
    return res.status(400).json({ error: "ID do pagamento inválido." });
  }

  try {
    const pagamento = await buscarPagamentoPorId(tipo, idPagamento);
    if (!pagamento) {
      return res.status(404).json({ error: "Nenhum resultado encontrado!" });
    }
    return res.status(200).json(pagamento);
  } catch (error) {
    console.error("Erro ao buscar pagamento:", error);
    return res.status(500).json({ message: "Erro interno do servidor." });
  }
}

// [RF021] Cadastrar pagamento
export async function cadastrarPagamento(req: Request, res: Response) {
  const { tipo, fk_id, cpfPagador, valor, dataPagamento, formaPagamento, status } = req.body ?? {};

  const faltamCamposDoAvulso = tipo === "avulso" &&
    [valor, dataPagamento, formaPagamento].some(
      (campo) => campo === undefined || campo === null || campo === ""
    );
  if (!tipo || !fk_id || valor === undefined || !status || faltamCamposDoAvulso) {
    return res.status(400).json({ error: "Preencha todos os campos obrigatórios!" });
  }

  if (!tipoValido(tipo)) {
    return res.status(400).json({ error: "Tipo inválido! Use 'avulso' ou 'assinatura'." });
  }
  const cpfPagadorNormalizado =
    cpfPagador === undefined || cpfPagador === null || cpfPagador === ""
      ? null
      : typeof cpfPagador === "string"
        ? cpfPagador.replace(/\D/g, "")
        : "";
  if (cpfPagadorNormalizado !== null && !isValidCpf(cpfPagadorNormalizado)) {
    return res.status(400).json({
      error: "CPF do pagador inválido. Confira os 11 dígitos e os dígitos verificadores, ou deixe o campo em branco; o CPF é opcional para pagamentos de compras.",
    });
  }

  const erroCamposPagamento = validarCamposPagamento(dataPagamento, formaPagamento);
  if (erroCamposPagamento) {
    return res.status(400).json({ error: erroCamposPagamento });
  }

  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0 || valor > 99999.99 || Math.abs(valor * 100 - Math.round(valor * 100)) > 1e-7) {
    return res.status(400).json({ error: "Valor inválido!" });
  }

  if (!STATUS_VALIDOS.includes(status)) {
    return res.status(400).json({ error: `Status inválido! Use: ${STATUS_VALIDOS.join(", ")}.` });
  }

  if (!Number.isSafeInteger(Number(fk_id)) || Number(fk_id) <= 0) {
    return res.status(400).json({ error: "Vínculo inválido." });
  }
  try {
    const pagamento = await criarPagamento({
      tipo,
      fk_id: Number(fk_id),
      cpfPagador: cpfPagadorNormalizado,
      valor,
      dataPagamento,
      formaPagamento,
      status,
    });

    return res.status(201).json({
      message: "Operação realizada com sucesso!",
      pagamento,
    });
  } catch (error) {
    if (error instanceof PagamentoErro) return res.status(error.codigo === "SALDO_INSUFICIENTE" ? 409 : 404).json({ error: error.codigo === "SALDO_INSUFICIENTE" ? "O valor excede o saldo disponível da compra." : "Compra não encontrada." });
    console.error("Erro ao cadastrar pagamento:", error);
    return res.status(500).json({ message: "Erro interno do servidor." });
  }
}

// [RF022] Atualizar pagamento
export async function editarPagamento(req: Request, res: Response) {
  const { tipo } = req.params;
  const idPagamento = Number(req.params.id_pagamento);

  if (!tipoValido(tipo)) {
    return res.status(400).json({ error: "Tipo inválido! Use 'avulso' ou 'assinatura'." });
  }

  if (!Number.isSafeInteger(idPagamento) || idPagamento <= 0) {
    return res.status(400).json({ error: "ID do pagamento inválido." });
  }

  const { fk_id, valor, dataPagamento, formaPagamento, status } = req.body ?? {};

  const faltamCamposDoAvulso = tipo === "avulso" &&
    [valor, dataPagamento, formaPagamento].some(
      (campo) => campo === undefined || campo === null || campo === ""
    );
  if (valor === undefined || !status || faltamCamposDoAvulso) {
    return res.status(400).json({ error: "Preencha todos os campos obrigatórios!" });
  }

  let idCompra: number | undefined;
  if (tipo === "avulso" && fk_id !== undefined) {
    if (fk_id === null || fk_id === "") {
      return res.status(400).json({ error: "Preencha todos os campos obrigatórios!" });
    }
    if (typeof fk_id !== "number" || !Number.isSafeInteger(fk_id) || fk_id <= 0) {
      return res.status(400).json({ error: "Vínculo inválido." });
    }
    idCompra = fk_id;
  }

  const erroCamposPagamento = validarCamposPagamento(dataPagamento, formaPagamento);
  if (erroCamposPagamento) {
    return res.status(400).json({ error: erroCamposPagamento });
  }

  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0 || valor > 99999.99 || Math.abs(valor * 100 - Math.round(valor * 100)) > 1e-7) {
    return res.status(400).json({ error: "Valor inválido!" });
  }

  if (!STATUS_VALIDOS.includes(status)) {
    return res.status(400).json({ error: `Status inválido! Use: ${STATUS_VALIDOS.join(", ")}.` });
  }

  let cpfPagador: string | null | undefined;
  if (Object.prototype.hasOwnProperty.call(req.body, "cpfPagador")) {
    const cpfInformado = req.body.cpfPagador;
    cpfPagador =
      cpfInformado === null || cpfInformado === ""
        ? null
        : typeof cpfInformado === "string"
          ? cpfInformado.replace(/\D/g, "")
          : "";
    if (cpfPagador !== null && !isValidCpf(cpfPagador)) {
      return res.status(400).json({
        error: "CPF do pagador inválido. Confira os 11 dígitos e os dígitos verificadores, ou deixe o campo em branco; o CPF é opcional para pagamentos de compras.",
      });
    }
  }

  try {
    const existente = await buscarPagamentoPorId(tipo, idPagamento);
    if (!existente) {
      return res.status(404).json({ error: "Nenhum resultado encontrado!" });
    }

    const pagamento = await atualizarPagamento(tipo, idPagamento, {
      fk_id: idCompra,
      valor,
      cpfPagador,
      dataPagamento,
      formaPagamento,
      status,
    });

    if (!pagamento) return res.status(404).json({ error: "Pagamento não encontrado." });
    return res.status(200).json({
      message: tipo === "avulso" ? "Alteração realizada com sucesso!" : "Operação realizada com sucesso!",
      pagamento,
    });
  } catch (error) {
    if (error instanceof PagamentoErro && error.codigo === "SEM_ALTERACAO") {
      return res.status(409).json({ error: "O pagamento não foi alterado" });
    }
    if (error instanceof PagamentoErro) return res.status(error.codigo === "SALDO_INSUFICIENTE" ? 409 : 404).json({ error: error.codigo === "SALDO_INSUFICIENTE" ? "O valor excede o saldo disponível da compra." : "Compra não encontrada." });
    console.error("Erro ao atualizar pagamento:", error);
    return res.status(500).json({ message: "Erro interno do servidor." });
  }
}

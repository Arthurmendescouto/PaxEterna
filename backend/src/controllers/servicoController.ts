import { Request, Response } from "express";
import * as servicoModel from "../models/servicoModel";

function responderNomeDuplicado(error: unknown, res: Response): boolean {
  if (!(error instanceof Error) || !("code" in error) || error.code !== "ER_DUP_ENTRY") {
    return false;
  }

  res.status(409).json({ error: "Um serviço com o mesmo nome exato já existe!" });
  return true;
}

// [RF020] Lista o catálogo ou consulta por nome e descrição.
export const listarServicos = async (req: Request, res: Response) => {
  const { nome, descricao } = req.query;
  if (
    (nome !== undefined && typeof nome !== "string") ||
    (descricao !== undefined && typeof descricao !== "string")
  ) {
    return res.status(400).json({ error: "Filtros de serviço inválidos." });
  }

  try {
    const servicos = await servicoModel.listarServicos(nome?.trim(), descricao?.trim());
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(servicos);
  } catch (error) {
    console.error("Erro ao listar serviços:", error);
    return res.status(500).json({ error: "Erro de conexão. Tente novamente mais tarde." });
  }
};

function validarServico(body: { nome?: unknown; valor?: unknown; descricao?: unknown } | null | undefined):
  servicoModel.ServicoInput | { error: string } {
  const { nome, valor, descricao } = body ?? {};
  const nomeServico = typeof nome === "string" ? nome.trim() : "";
  if (
    nome == null || (typeof nome === "string" && nomeServico === "") ||
    valor == null || (typeof valor === "string" && valor.trim() === "")
  ) {
    return { error: "Preencha todos os campos obrigatórios!" };
  }

  if (!nomeServico || [...nomeServico].length > 100) {
    return { error: "Informe um nome de até 100 caracteres." };
  }

  const valorInformado = typeof valor === "number" || typeof valor === "string"
    ? String(valor).trim()
    : "";
  // O valor deve caber em DECIMAL(7,2) UNSIGNED sem arredondamento.
  if (!/^0*\d{1,5}(?:\.\d{1,2})?$/.test(valorInformado)) {
    return { error: "Valor inválido!" };
  }

  if (descricao != null && (typeof descricao !== "string" || Buffer.byteLength(descricao, "utf8") > 65535)) {
    return { error: "Descrição inválida." };
  }

  return { nome: nomeServico, valor: Number(valorInformado).toFixed(2), descricao };
}

// [RF017] Cadastra um serviço com nome único no catálogo.
export const cadastrarServico = async (req: Request, res: Response) => {
  const dados = validarServico(req.body);
  if ("error" in dados) return res.status(400).json(dados);

  try {
    const servico = await servicoModel.criarServico(dados);
    return res.status(201).json({
      message: "Operação realizada com sucesso!",
      servico,
    });
  } catch (error) {
    if (responderNomeDuplicado(error, res)) return;
    console.error("Erro ao cadastrar serviço:", error);
    return res.status(500).json({ error: "Erro de conexão. Tente novamente mais tarde." });
  }
};

// [RF018] Atualiza nome, descrição e valor de um serviço.
export const atualizarServico = async (req: Request, res: Response) => {
  const { id_recurso } = req.params;
  const idRecurso = Number(id_recurso);
  if (!/^\d+$/.test(id_recurso) || !Number.isSafeInteger(idRecurso) || idRecurso <= 0) {
    return res.status(400).json({ error: "Identificador de serviço inválido." });
  }

  const dados = validarServico(req.body);
  if ("error" in dados) return res.status(400).json(dados);

  try {
    const servico = await servicoModel.atualizarServico(idRecurso, dados);
    if (!servico) {
      return res.status(404).json({ error: "Serviço não encontrado." });
    }

    return res.status(200).json({
      message: "Operação realizada com sucesso!",
      servico,
    });
  } catch (error) {
    if (responderNomeDuplicado(error, res)) return;
    console.error("Erro ao atualizar serviço:", error);
    return res.status(500).json({ error: "Erro de conexão. Tente novamente mais tarde." });
  }
};

// [RF019] Exclui um serviço sem unidades em estoque.
export const excluirServico = async (req: Request, res: Response) => {
  const { id_recurso } = req.params;
  const idRecurso = Number(id_recurso);
  if (!/^\d+$/.test(id_recurso) || !Number.isSafeInteger(idRecurso) || idRecurso <= 0) {
    return res.status(400).json({ error: "Identificador de serviço inválido." });
  }

  try {
    const resultado = await servicoModel.removerServico(idRecurso);
    if (resultado === "nao_encontrado") {
      return res.status(404).json({ error: "Serviço não encontrado." });
    }
    if (resultado === "em_estoque") {
      return res.status(409).json({
        error: "Não é possível excluir: este serviço ainda possui unidades em estoque!",
      });
    }
    return res.status(200).json({ message: "Serviço excluído com sucesso!" });
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED")
    ) {
      return res.status(409).json({
        error: "Não é possível excluir este serviço porque existem registros vinculados a ele.",
      });
    }

    console.error("Erro ao excluir serviço:", error);
    return res.status(500).json({ error: "Erro de conexão. Tente novamente mais tarde." });
  }
};

import { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../config/db";

export async function listarServicos(nome = "", descricao = "") {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id_recurso, nome, descricao, valor
       FROM Recurso
      WHERE tipo = 'servico'
        AND (? = '' OR LOCATE(LOWER(?), LOWER(nome)) > 0)
        AND (? = '' OR LOCATE(LOWER(?), LOWER(descricao)) > 0)
      ORDER BY nome, id_recurso`,
    [nome, nome, descricao, descricao],
  );
  return rows;
}

export interface ServicoInput {
  nome: string;
  valor: string;
  descricao?: string | null;
}

export async function criarServico({ nome, valor, descricao = null }: ServicoInput) {
  const [result] = await pool.execute<ResultSetHeader>(
    `INSERT INTO Recurso (nome, valor, descricao, tipo, unidade_medida)
     VALUES (?, ?, ?, 'servico', 'unidade')`,
    [nome, valor, descricao],
  );

  return { id_recurso: result.insertId, nome, valor, descricao };
}

export async function atualizarServico(
  idRecurso: number,
  { nome, valor, descricao = null }: ServicoInput,
) {
  const [result] = await pool.execute<ResultSetHeader>(
    `UPDATE Recurso
        SET nome = ?, valor = ?, descricao = ?
      WHERE id_recurso = ? AND tipo = 'servico'`,
    [nome, valor, descricao, idRecurso],
  );

  // O mysql2 usa FOUND_ROWS, então uma atualização sem mudanças também encontra o registro.
  if (result.affectedRows === 0) return null;

  return { id_recurso: idRecurso, nome, valor, descricao };
}

export async function removerServico(
  idRecurso: number,
): Promise<"removido" | "nao_encontrado" | "em_estoque"> {
  const conexao = await pool.getConnection();
  try {
    await conexao.beginTransaction();
    const [servicos] = await conexao.execute<(RowDataPacket & { quantidade: number })[]>(
      `SELECT quantidade FROM Recurso
        WHERE id_recurso = ? AND tipo = 'servico'
        FOR UPDATE`,
      [idRecurso],
    );
    const servico = servicos[0];
    if (!servico || servico.quantidade > 0) {
      await conexao.rollback();
      return servico ? "em_estoque" : "nao_encontrado";
    }

    await conexao.execute(
      "DELETE FROM Recurso WHERE id_recurso = ? AND tipo = 'servico'",
      [idRecurso],
    );
    await conexao.commit();
    return "removido";
  } catch (error) {
    await conexao.rollback();
    throw error;
  } finally {
    conexao.release();
  }
}

import { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../config/db";

// avulso = Pagamento_avulso (venda/compra); assinatura = Pagamento_contrato
export type TipoPagamento = "avulso" | "assinatura";

export interface Pagamento extends RowDataPacket {
  id_pagamento: number;
  tipo: TipoPagamento;
  valor: string;
  forma_pagamento: FormaPagamento;
  status: "pago" | "cancelado";
  data_pagamento: string;
  id_compra: number | null;
  id_contrato: number | null;
  cpf: string | null;
  nome: string | null;
}

export interface VinculoPagamento extends RowDataPacket {
  id: number;
  valor: string;
  data_inicio: string;
  data_termino: string | null;
}

export async function buscarVinculosPagamento(
  tipo: TipoPagamento,
  cpf: string | null
): Promise<VinculoPagamento[]> {
  const consulta =
    tipo === "avulso"
      ? `SELECT id_compra AS id,
                (valor_total - COALESCE((SELECT SUM(valor) FROM Pagamento_avulso WHERE fk_Compra_id_compra = Compra.id_compra AND status != 'cancelado'), 0)) AS valor,
                DATE_FORMAT(data_compra, '%Y-%m-%d') AS data_inicio,
                NULL AS data_termino
           FROM Compra
          ${cpf === null ? "" : "WHERE fk_Cliente_cpf = ?"}
          ORDER BY id_compra DESC`
      : `SELECT id_contrato AS id,
                valor_contrato AS valor,
                DATE_FORMAT(data_inicio, '%Y-%m-%d') AS data_inicio,
                DATE_FORMAT(data_termino, '%Y-%m-%d') AS data_termino
           FROM Contrato
          WHERE fk_Cliente_cpf = ? AND status = 'ativo'
          ORDER BY id_contrato DESC`;

  const [rows] = await pool.query<VinculoPagamento[]>(
    consulta,
    cpf === null && tipo === "avulso" ? [] : [cpf]
  );
  return rows;
}

// Junta as duas tabelas de pagamento numa única listagem.
const SELECT_PAGAMENTOS = `
  SELECT * FROM (
    SELECT pa.id_pagamento,
           'avulso' AS tipo,
           pa.valor,
           pa.forma_pagamento,
           pa.status,
           DATE_FORMAT(pa.data_pagamento, '%Y-%m-%d') AS data_pagamento,
           pa.fk_Compra_id_compra AS id_compra,
           NULL AS id_contrato,
           pa.cpf_pagador AS cpf,
           cl.nome
      FROM Pagamento_avulso pa
      JOIN Compra c ON c.id_compra = pa.fk_Compra_id_compra
      LEFT JOIN Cliente cl ON cl.cpf = pa.cpf_pagador
    UNION ALL
    SELECT pc.id_pagamento,
           'assinatura' AS tipo,
           pc.valor,
           pc.forma_pagamento,
           pc.status,
           DATE_FORMAT(pc.data_pagamento, '%Y-%m-%d') AS data_pagamento,
           NULL AS id_compra,
           pc.fk_Contrato_id_contrato AS id_contrato,
           ct.fk_Cliente_cpf AS cpf,
           cl.nome
      FROM Pagamento_contrato pc
      JOIN Contrato ct ON ct.id_contrato = pc.fk_Contrato_id_contrato
      LEFT JOIN Cliente cl ON cl.cpf = ct.fk_Cliente_cpf
  ) pagamentos
`;

export async function buscarTodosPagamentos(
  tipo?: TipoPagamento,
  idPagamento?: number,
): Promise<Pagamento[]> {
  const filtros: string[] = [];
  const parametros: (string | number)[] = [];
  if (tipo) {
    filtros.push("tipo = ?");
    parametros.push(tipo);
  }
  if (idPagamento !== undefined) {
    filtros.push("id_pagamento = ?");
    parametros.push(idPagamento);
  }

  const [rows] = await pool.query<Pagamento[]>(
    `${SELECT_PAGAMENTOS}
     ${filtros.length ? `WHERE ${filtros.join(" AND ")}` : ""}
     ORDER BY id_pagamento DESC, tipo`,
    parametros
  );
  return rows;
}

// O id_pagamento se repete entre as duas tabelas, por isso a busca
// precisa do tipo junto.
export async function buscarPagamentoPorId(
  tipo: TipoPagamento,
  idPagamento: number
): Promise<Pagamento | null> {
  const [rows] = await pool.query<Pagamento[]>(
    `${SELECT_PAGAMENTOS} WHERE tipo = ? AND id_pagamento = ?`,
    [tipo, idPagamento]
  );
  return rows[0] ?? null;
}

export type FormaPagamento =
  | "dinheiro"
  | "cartao de credito"
  | "cartao de debito"
  | "pix"
  | "boleto";

export type StatusPagamento = "pago" | "cancelado";

export interface PagamentoInput {
  tipo: TipoPagamento;
  fk_id: number; // id_compra (avulso) ou id_contrato (assinatura)
  cpfPagador?: string | null;
  valor: number;
  dataPagamento: string;
  formaPagamento: FormaPagamento;
  status: StatusPagamento;
}

type PagamentoAtualizacao = Omit<PagamentoInput, "tipo" | "fk_id"> & { fk_id?: number };

export class PagamentoErro extends Error {
  constructor(public readonly codigo: "COMPRA_NAO_ENCONTRADA" | "SALDO_INSUFICIENTE" | "SEM_ALTERACAO") {
    super(codigo);
  }
}

async function verificarSaldo(
  connection: Awaited<ReturnType<typeof pool.getConnection>>,
  idCompra: number, valor: number, status: StatusPagamento, idExcluir = 0
) {
  const [compras] = await connection.execute<RowDataPacket[]>(
    "SELECT valor_total FROM Compra WHERE id_compra = ? FOR UPDATE", [idCompra]
  );
  if (!compras.length) throw new PagamentoErro("COMPRA_NAO_ENCONTRADA");
  const [totais] = await connection.execute<RowDataPacket[]>(
    "SELECT COALESCE(SUM(valor), 0) AS total FROM Pagamento_avulso WHERE fk_Compra_id_compra = ? AND status != 'cancelado' AND id_pagamento != ?",
    [idCompra, idExcluir]
  );
  const centavos = (n: number | string) => Math.round(Number(n) * 100);
  if (status !== "cancelado" && centavos(totais[0].total) + centavos(valor) > centavos(compras[0].valor_total)) {
    throw new PagamentoErro("SALDO_INSUFICIENTE");
  }
}

export async function criarPagamento(input: PagamentoInput): Promise<Pagamento | null> {
  const { tipo, fk_id, cpfPagador = null, valor, dataPagamento, formaPagamento, status } = input;

  if (tipo === "avulso") {
    const connection = await pool.getConnection();
    let id: number;
    try {
      await connection.beginTransaction();
      await verificarSaldo(connection, fk_id, valor, status);
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO Pagamento_avulso (fk_Compra_id_compra, cpf_pagador, valor, data_pagamento, forma_pagamento, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [fk_id, cpfPagador, valor, dataPagamento, formaPagamento, status]
      );
      id = result.insertId;
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
    return buscarPagamentoPorId("avulso", id);
  } else {
    const [result]: any = await pool.execute(
      `INSERT INTO Pagamento_contrato (fk_Contrato_id_contrato, valor, data_pagamento, forma_pagamento, status)
       VALUES (?, ?, ?, ?, ?)`,
      [fk_id, valor, dataPagamento, formaPagamento, status]
    );
    return buscarPagamentoPorId("assinatura", result.insertId);
  }
}

export async function atualizarPagamento(
  tipo: TipoPagamento,
  idPagamento: number,
  input: PagamentoAtualizacao
): Promise<Pagamento | null> {
  const { fk_id, cpfPagador, valor, dataPagamento, formaPagamento, status } = input;

  if (tipo === "avulso") {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute<RowDataPacket[]>(
        `SELECT fk_Compra_id_compra AS id, cpf_pagador, valor,
                DATE_FORMAT(data_pagamento, '%Y-%m-%d') AS data_pagamento,
                forma_pagamento, status
           FROM Pagamento_avulso
          WHERE id_pagamento = ?
          FOR UPDATE`,
        [idPagamento]
      );
      if (!rows.length) { await connection.rollback(); return null; }

      const atual = rows[0];
      const idCompra = fk_id ?? atual.id;
      const cpfFinal = cpfPagador === undefined ? atual.cpf_pagador : cpfPagador;
      if (
        idCompra === atual.id &&
        cpfFinal === atual.cpf_pagador &&
        valor === Number(atual.valor) &&
        dataPagamento === atual.data_pagamento &&
        formaPagamento === atual.forma_pagamento &&
        status === atual.status
      ) {
        throw new PagamentoErro("SEM_ALTERACAO");
      }

      if (idCompra !== atual.id) {
        await connection.execute(
          "SELECT id_compra FROM Compra WHERE id_compra IN (?, ?) ORDER BY id_compra FOR UPDATE",
          [atual.id, idCompra]
        );
      }
      await verificarSaldo(connection, idCompra, valor, status, idPagamento);
      await connection.execute(
        `UPDATE Pagamento_avulso
            SET fk_Compra_id_compra = ?, cpf_pagador = ?, valor = ?, data_pagamento = ?,
                forma_pagamento = ?, status = ?
          WHERE id_pagamento = ?`,
        [idCompra, cpfFinal, valor, dataPagamento, formaPagamento, status, idPagamento]
      );
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
  } else {
    await pool.execute(
      `UPDATE Pagamento_contrato
          SET valor = ?, data_pagamento = ?, forma_pagamento = ?, status = ?
        WHERE id_pagamento = ?`,
      [valor, dataPagamento, formaPagamento, status, idPagamento]
    );
  }

  return buscarPagamentoPorId(tipo, idPagamento);
}

export async function removerPagamento(
  tipo: TipoPagamento,
  idPagamento: number
): Promise<boolean> {
  const tabela = tipo === "avulso" ? "Pagamento_avulso" : "Pagamento_contrato";
  const [result] = await pool.execute<ResultSetHeader>(
    `DELETE FROM ${tabela} WHERE id_pagamento = ?`,
    [idPagamento]
  );
  return result.affectedRows > 0;
}

export type TipoPagamento = 'avulso' | 'assinatura'

export type FormaPagamento =
  | 'dinheiro'
  | 'cartao de credito'
  | 'cartao de debito'
  | 'pix'
  | 'boleto'

export type StatusPagamento = 'pago' | 'cancelado'

export interface Pagamento {
  id: number
  tipo: TipoPagamento
  valor: number
  formaPagamento: FormaPagamento
  status: StatusPagamento
  dataPagamento: string
  idCompra: number | null
  idContrato: number | null
  cpf: string | null
  nome: string | null
}

export interface VinculoPagamento {
  id: number
  valor: number
  dataInicio: string
  dataTermino: string | null
}

export interface PagamentoFormulario {
  tipo: TipoPagamento
  fk_id: number
  cpfPagador?: string | null
  valor: number
  dataPagamento: string
  formaPagamento: FormaPagamento
  status: StatusPagamento
}

export type PagamentoAtualizacao = Omit<PagamentoFormulario, 'tipo' | 'fk_id'> & { fk_id?: number }

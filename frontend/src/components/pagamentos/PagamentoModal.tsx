import type { Pagamento } from '../../types/pagamento'
import { formatarCpf, formatarData, formatarValor } from '../../utils/formatadores'

interface PagamentoModalProps {
  pagamento: Pagamento
  onClose: () => void
}

const FORMAS_PAGAMENTO: Record<string, string> = {
  'dinheiro': 'Dinheiro',
  'cartao de credito': 'Cartão de crédito',
  'cartao de debito': 'Cartão de débito',
  'pix': 'Pix',
  'boleto': 'Boleto',
}

const STATUS_PAGAMENTO: Record<string, string> = {
  'pago': 'Pago',
  'pendente': 'Pendente',
  'cancelado': 'Cancelado',
}

export default function PagamentoModal({ pagamento, onClose }: PagamentoModalProps) {
  const informacoes: [string, string][] = [
    ['ID', String(pagamento.id)],
    ['Tipo', pagamento.tipo === 'avulso' ? 'Avulso' : 'Assinatura'],
    ['Nome do Cliente', pagamento.nome ?? '—'],
    ['CPF do Cliente', pagamento.cpf ? formatarCpf(pagamento.cpf) : '—'],
    ['Valor', formatarValor(pagamento.valor)],
    ['Forma de Pagamento', pagamento.formaPagamento ? FORMAS_PAGAMENTO[pagamento.formaPagamento] ?? pagamento.formaPagamento : '—'],
    ['Status', STATUS_PAGAMENTO[pagamento.status] ?? pagamento.status],
    ['Data do Pagamento', pagamento.dataPagamento ? formatarData(pagamento.dataPagamento) : '—'],
    ['Compra Vinculada', pagamento.idCompra ? `#${pagamento.idCompra}` : '—'],
    ['Contrato Vinculado', pagamento.idContrato ? `#${pagamento.idContrato}` : '—'],
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detalhes-pagamento-titulo"
    >
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <h2
              id="detalhes-pagamento-titulo"
              className="text-lg font-semibold text-gray-900"
            >
              Consultar Pagamento
            </h2>
            <p className="text-sm text-gray-500">Detalhes do pagamento</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md px-2 py-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
            aria-label="Fechar"
          >
            ×
          </button>
        </div>

        <div className="grid gap-4 px-6 py-6 sm:grid-cols-2">
          {informacoes.map(([label, valor]) => (
            <div key={label}>
              <p className="text-xs font-medium text-gray-500">{label}</p>
              <p className="mt-1 text-sm text-gray-900">{valor || '—'}</p>
            </div>
          ))}
        </div>

        <div className="flex justify-end px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md bg-[#2d5082] px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-800"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}

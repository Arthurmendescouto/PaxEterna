import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import AddIcon from '@mui/icons-material/Add'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import PaymentsIcon from '@mui/icons-material/Payments'
import SearchIcon from '@mui/icons-material/Search'
import VisibilityIcon from '@mui/icons-material/Visibility'

import {
  atualizarPagamento,
  cadastrarPagamento,
  consultarPagamento,
  listarPagamentos,
  listarVinculosPagamento,
} from '../../services/pagamentoService'
import { buscarCliente } from '../../services/clienteService'
import type {
  FormaPagamento,
  Pagamento,
  VinculoPagamento,
} from '../../types/pagamento'
import {
  formatarCpf,
  formatarData,
  formatarValor,
  somenteDigitos,
} from '../../utils/formatadores'

type PagamentosProps = {
  onVoltar?: () => void
}

const PAGAMENTOS_POR_PAGINA = 10
const FORMAS_PAGAMENTO = [
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'cartao de credito', rotulo: 'Cartão de crédito' },
  { valor: 'cartao de debito', rotulo: 'Cartão de débito' },
  { valor: 'pix', rotulo: 'Pix' },
  { valor: 'boleto', rotulo: 'Boleto' },
] as const

function dataAtualLocal() {
  const data = new Date()
  const ano = data.getFullYear()
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

function mesmaChave(a: Pagamento, b: Pagamento) {
  return a.id === b.id && a.tipo === b.tipo
}

export default function Pagamentos({ onVoltar }: PagamentosProps) {
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [atualizacao, setAtualizacao] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [pagamentoSelecionado, setPagamentoSelecionado] = useState<Pagamento | null>(null)
  const [consultandoDetalhes, setConsultandoDetalhes] = useState(false)
  const [cadastroAberto, setCadastroAberto] = useState(false)
  const [pagamentoEmEdicao, setPagamentoEmEdicao] = useState<Pagamento | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [estornando, setEstornando] = useState(false)
  const [mensagemSucesso, setMensagemSucesso] = useState('')
  const [cpf, setCpf] = useState('')
  const [consultandoCliente, setConsultandoCliente] = useState(false)
  const [erroCpf, setErroCpf] = useState('')
  const [nome, setNome] = useState('')
  const [valor, setValor] = useState('')
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento | ''>('')
  const [dataPagamento, setDataPagamento] = useState('')
  const [vinculos, setVinculos] = useState<VinculoPagamento[]>([])
  const [vinculoId, setVinculoId] = useState('')
  const [carregandoVinculos, setCarregandoVinculos] = useState(false)
  const [erroFormulario, setErroFormulario] = useState('')
  const requisicaoCpf = useRef(0)
  const [pagamentoParaEstornar, setPagamentoParaEstornar] = useState<Pagamento | null>(null)

  useEffect(() => {
    const controlador = new AbortController()
    const { signal } = controlador
    const temporizador = window.setTimeout(async () => {
      try {
        const resultado = await listarPagamentos(busca, signal)
        if (!signal.aborted) setPagamentos(resultado)
      } catch (erroRequisicao) {
        if (!signal.aborted) {
          setPagamentos([])
          setErro(erroRequisicao instanceof Error
            ? erroRequisicao.message
            : 'Não foi possível carregar os pagamentos.')
        }
      } finally {
        if (!signal.aborted) setCarregando(false)
      }
    }, busca.trim() ? 300 : 0)

    return () => {
      window.clearTimeout(temporizador)
      controlador.abort()
    }
  }, [busca, atualizacao])

  useEffect(() => {
    if (!cadastroAberto || pagamentoEmEdicao?.tipo === 'assinatura') return

    let cancelada = false
    setCarregandoVinculos(true)

    listarVinculosPagamento('avulso', null)
      .then((resultado) => {
        if (!cancelada) setVinculos(resultado)
      })
      .catch((erroRequisicao: Error) => {
        if (!cancelada) setErroFormulario(erroRequisicao.message)
      })
      .finally(() => {
        if (!cancelada) setCarregandoVinculos(false)
      })

    return () => {
      cancelada = true
    }
  }, [cadastroAberto, pagamentoEmEdicao])

  useEffect(() => {
    if (!cadastroAberto || pagamentoEmEdicao?.tipo === 'assinatura') return

    const cpfInformado = somenteDigitos(cpf)
    const requisicaoAtual = ++requisicaoCpf.current
    if (cpfInformado.length !== 11) {
      setNome('')
      setErroCpf('')
      setConsultandoCliente(false)
      return
    }

    setNome('')
    setErroCpf('')
    setConsultandoCliente(true)
    const temporizador = window.setTimeout(() => {
      buscarCliente(cpfInformado)
        .then((cliente) => {
          if (requisicaoAtual === requisicaoCpf.current) setNome(cliente.nome)
        })
        .catch((erroRequisicao: Error) => {
          if (requisicaoAtual === requisicaoCpf.current) setErroCpf(erroRequisicao.message)
        })
        .finally(() => {
          if (requisicaoAtual === requisicaoCpf.current) setConsultandoCliente(false)
        })
    }, 350)

    return () => window.clearTimeout(temporizador)
  }, [cadastroAberto, cpf, pagamentoEmEdicao])

  const totalPaginas = Math.max(1, Math.ceil(pagamentos.length / PAGAMENTOS_POR_PAGINA))
  const paginaAtual = Math.min(pagina, totalPaginas)
  const permiteVinculoCompra = pagamentoEmEdicao?.tipo !== 'assinatura'
  const exigeSaldo = pagamentoEmEdicao?.status !== 'cancelado'
  const saldoParaPagamento = (vinculo: VinculoPagamento) => {
    if (pagamentoEmEdicao?.idCompra === vinculo.id && pagamentoEmEdicao.status === 'pago') {
      // O saldo da compra já desconta o valor deste mesmo pagamento.
      return (Math.round(vinculo.valor * 100) + Math.round(pagamentoEmEdicao.valor * 100)) / 100
    }
    return vinculo.valor
  }
  const compraSelecionada = vinculos.find((vinculo) => String(vinculo.id) === vinculoId)
  const saldoCompraSelecionada = compraSelecionada ? saldoParaPagamento(compraSelecionada) : undefined
  const pagamentosDaPagina = pagamentos.slice(
    (paginaAtual - 1) * PAGAMENTOS_POR_PAGINA,
    paginaAtual * PAGAMENTOS_POR_PAGINA
  )

  const recarregarPagamentos = () => {
    setErro('')
    setCarregando(true)
    setAtualizacao((atual) => atual + 1)
  }

  const abrirConsulta = async (pagamento: Pagamento) => {
    setErro('')
    setConsultandoDetalhes(true)
    try {
      setPagamentoSelecionado(await consultarPagamento(pagamento.tipo, pagamento.id))
    } catch (erroRequisicao) {
      setErro(erroRequisicao instanceof Error
        ? erroRequisicao.message
        : 'Não foi possível consultar o pagamento.')
    } finally {
      setConsultandoDetalhes(false)
    }
  }

  const abrirCadastro = () => {
    requisicaoCpf.current += 1
    setPagamentoEmEdicao(null)
    setCpf('')
    setConsultandoCliente(false)
    setErroCpf('')
    setNome('')
    setValor('')
    setFormaPagamento('')
    setDataPagamento(dataAtualLocal())
    setVinculos([])
    setVinculoId('')
    setCarregandoVinculos(true)
    setErroFormulario('')
    setMensagemSucesso('')
    setErro('')
    setCadastroAberto(true)
  }

  const abrirEdicao = (pagamento: Pagamento) => {
    requisicaoCpf.current += 1
    setPagamentoEmEdicao(pagamento)
    setCpf(formatarCpf(pagamento.cpf ?? ''))
    setConsultandoCliente(false)
    setErroCpf('')
    setNome(pagamento.nome ?? '')
    setValor(String(pagamento.valor))
    setFormaPagamento(pagamento.formaPagamento ?? '')
    setDataPagamento(pagamento.dataPagamento ?? '')
    setVinculos([])
    setVinculoId(pagamento.idCompra ? String(pagamento.idCompra) : '')
    setCarregandoVinculos(pagamento.tipo === 'avulso')
    setErroFormulario('')
    setMensagemSucesso('')
    setErro('')
    setCadastroAberto(true)
  }

  const fecharCadastro = () => {
    requisicaoCpf.current += 1
    setConsultandoCliente(false)
    setCadastroAberto(false)
    setPagamentoEmEdicao(null)
    setVinculos([])
    setVinculoId('')
  }

  const salvarPagamento = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const valorNumerico = Number(valor)

    if (permiteVinculoCompra && (!vinculoId || !valor || !dataPagamento || !formaPagamento)) {
      setErroFormulario('Preencha todos os campos obrigatórios!')
      return
    }

    if (!dataPagamento) {
      setErroFormulario('Informe a data do pagamento.')
      return
    }

    if (!formaPagamento) {
      setErroFormulario('Selecione a forma de pagamento.')
      return
    }

    if (cpf.trim() && somenteDigitos(cpf).length !== 11) {
      setErroFormulario('O CPF precisa ter 11 dígitos. Confira o número ou deixe o campo vazio; ele é opcional.')
      return
    }

    if (
      !valor ||
      !Number.isFinite(valorNumerico) ||
      valorNumerico <= 0
    ) {
      setErroFormulario('Valor inválido!')
      return
    }

    if (
      permiteVinculoCompra &&
      exigeSaldo &&
      saldoCompraSelecionada !== undefined &&
      valorNumerico > saldoCompraSelecionada
    ) {
      setErroFormulario(`O valor não pode ultrapassar o saldo restante de ${formatarValor(saldoCompraSelecionada)}.`)
      return
    }

    if (permiteVinculoCompra && (!Number.isSafeInteger(Number(vinculoId)) || Number(vinculoId) <= 0)) {
      setErroFormulario('Selecione uma compra para vincular ao pagamento.')
      return
    }

    setSalvando(true)
    setErroFormulario('')
    try {
      const cpfPagador = cpf.trim() ? somenteDigitos(cpf) : null
      const dadosPagamento = {
        valor: valorNumerico,
        dataPagamento,
        formaPagamento,
        status: pagamentoEmEdicao?.status ?? 'pago',
      }

      if (pagamentoEmEdicao) {
        const pagamentoAtualizado = await atualizarPagamento(
          pagamentoEmEdicao.tipo,
          pagamentoEmEdicao.id,
          {
            ...dadosPagamento,
            ...(permiteVinculoCompra ? { cpfPagador, fk_id: Number(vinculoId) } : {}),
          }
        )
        setPagamentoSelecionado((atual) =>
          atual && mesmaChave(atual, pagamentoAtualizado) ? pagamentoAtualizado : atual
        )
        setMensagemSucesso(permiteVinculoCompra
          ? 'Alteração realizada com sucesso!'
          : 'Pagamento atualizado com sucesso!')
      } else {
        await cadastrarPagamento({
          ...dadosPagamento,
          tipo: 'avulso',
          fk_id: Number(vinculoId),
          cpfPagador,
        })
        setMensagemSucesso('Operação realizada com sucesso!')
      }

      recarregarPagamentos()
      fecharCadastro()
    } catch (erroRequisicao) {
      setErroFormulario(
        erroRequisicao instanceof Error
          ? erroRequisicao.message
          : 'Não foi possível salvar o pagamento.'
      )
    } finally {
      setSalvando(false)
    }
  }

  const confirmarEstorno = async () => {
    if (!pagamentoParaEstornar) return

    setEstornando(true)
    setErro('')
    try {
      const pagamentoCancelado = await atualizarPagamento(
        pagamentoParaEstornar.tipo,
        pagamentoParaEstornar.id,
        {
          valor: pagamentoParaEstornar.valor,
          dataPagamento: pagamentoParaEstornar.dataPagamento,
          formaPagamento: pagamentoParaEstornar.formaPagamento,
          status: 'cancelado',
        }
      )
      recarregarPagamentos()
      setPagamentoSelecionado((atual) =>
        atual && mesmaChave(atual, pagamentoCancelado) ? pagamentoCancelado : atual
      )
      setMensagemSucesso(`Pagamento #${pagamentoCancelado.id} estornado com sucesso.`)
      setPagamentoParaEstornar(null)
    } catch (erroRequisicao) {
      setErro(
        erroRequisicao instanceof Error
          ? erroRequisicao.message
          : 'Não foi possível estornar o pagamento.'
      )
    } finally {
      setEstornando(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-[#2d5082] text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/10">
              <PaymentsIcon />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Gerenciar Pagamentos</h1>
              <p className="text-sm text-blue-100">Cadastro, atualização e consulta de pagamentos</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onVoltar}
            className="flex cursor-pointer items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium transition hover:bg-blue-400 hover:shadow-md"
          >
            <ArrowBackIcon fontSize="small" />
            Voltar ao dashboard
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              fontSize="small"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="search"
              inputMode="numeric"
              value={busca}
              onChange={(event) => {
                setBusca(event.target.value)
                setPagina(1)
                setErro('')
                setCarregando(true)
              }}
              aria-label="Pesquisar pagamentos por ID"
              placeholder="Pesquisar por ID do pagamento..."
              className="w-full rounded-md border border-gray-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <button
            type="button"
            onClick={abrirCadastro}
            disabled={consultandoDetalhes}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#2d5082] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <AddIcon fontSize="small" />
            Cadastrar pagamento
          </button>
        </div>

        {mensagemSucesso && (
          <div
            className="mb-4 flex items-center justify-between gap-3 rounded-md bg-green-50 px-4 py-3 text-sm text-green-700"
            role="status"
          >
            <span>{mensagemSucesso}</span>
            <button
              type="button"
              onClick={() => setMensagemSucesso('')}
              aria-label="Fechar aviso"
              className="cursor-pointer text-green-500 hover:text-green-700"
            >
              ✕
            </button>
          </div>
        )}

        {erro && (
          <div className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {erro}
          </div>
        )}

        <p className="mb-3 text-sm text-gray-600" role="status">
          {carregando
            ? 'Carregando pagamentos...'
            : consultandoDetalhes
              ? 'Carregando detalhes do pagamento...'
              : <>Exibindo <strong>{pagamentos.length}</strong> pagamento(s)</>}
        </p>

        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="bg-gray-50 text-gray-800">
                <tr>
                  <th className="px-5 py-3 font-semibold">ID</th>
                  <th className="px-5 py-3 font-semibold">Nome</th>
                  <th className="px-5 py-3 font-semibold">CPF</th>
                  <th className="px-5 py-3 font-semibold">Vínculo</th>
                  <th className="px-5 py-3 font-semibold">Forma de pagamento</th>
                  <th className="px-5 py-3 font-semibold">Valor</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-center font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {!carregando && pagamentosDaPagina.map((pagamento) => (
                  <tr key={`${pagamento.tipo}:${pagamento.id}`} className="transition hover:bg-gray-50">
                    <td className="px-5 py-4 font-medium text-gray-800">#{pagamento.id}</td>
                    <td className="px-5 py-4 font-medium text-gray-800">{pagamento.nome ?? '—'}</td>
                    <td className="px-5 py-4 text-gray-600">
                      {pagamento.cpf ? formatarCpf(pagamento.cpf) : '—'}
                    </td>
                    <td className="px-5 py-4 text-gray-600">
                      {pagamento.tipo === 'avulso'
                        ? `Compra #${pagamento.idCompra}`
                        : `Contrato #${pagamento.idContrato}`}
                    </td>
                    <td className="px-5 py-4 text-gray-600">
                      {FORMAS_PAGAMENTO.find((forma) => forma.valor === pagamento.formaPagamento)?.rotulo ?? '—'}
                    </td>
                    <td className="px-5 py-4 font-medium text-gray-800">
                      {formatarValor(pagamento.valor)}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={
                          pagamento.status === 'pago'
                            ? 'inline-flex rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800'
                            : 'inline-flex rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-800'
                        }
                      >
                        {pagamento.status === 'pago' ? 'Pago' : 'Cancelado'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => abrirConsulta(pagamento)}
                        disabled={consultandoDetalhes}
                        title="Consultar pagamento"
                        aria-label={`Consultar pagamento ${pagamento.id}`}
                        className="cursor-pointer rounded-md px-3 py-1.5 text-blue-500 transition hover:bg-blue-50"
                      >
                        <VisibilityIcon fontSize="small" />
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirEdicao(pagamento)}
                        disabled={consultandoDetalhes}
                        title="Editar pagamento"
                        aria-label={`Editar pagamento ${pagamento.id}`}
                        className="cursor-pointer rounded-md px-3 py-1.5 text-green-600 transition hover:bg-green-50"
                      >
                        <EditIcon fontSize="small" />
                      </button>
                      {pagamento.status !== 'cancelado' && (
                        <button
                          type="button"
                          onClick={() => setPagamentoParaEstornar(pagamento)}
                          disabled={consultandoDetalhes}
                          title="Estornar pagamento"
                          aria-label={`Estornar pagamento ${pagamento.id}`}
                          className="cursor-pointer rounded-md px-3 py-1.5 text-red-500 transition hover:bg-red-50"
                        >
                          <DeleteIcon fontSize="small" />
                        </button>
                      )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!carregando && !erro && pagamentos.length === 0 && (
            <p className="px-6 py-12 text-center text-sm font-medium text-gray-700">
              {busca.trim() ? 'Nenhum resultado encontrado!' : 'Nenhum pagamento cadastrado.'}
            </p>
          )}
        </div>

        {!carregando && totalPaginas > 1 && (
          <div className="mt-4 flex items-center justify-end gap-2 text-sm">
            <button
              type="button"
              onClick={() => setPagina(paginaAtual - 1)}
              disabled={paginaAtual === 1}
              className="cursor-pointer rounded-md border border-gray-300 bg-white px-3 py-1.5 text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Anterior
            </button>
            <span className="text-gray-600">
              Página {paginaAtual} de {totalPaginas}
            </span>
            <button
              type="button"
              onClick={() => setPagina(paginaAtual + 1)}
              disabled={paginaAtual === totalPaginas}
              className="cursor-pointer rounded-md border border-gray-300 bg-white px-3 py-1.5 text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Próxima
            </button>
          </div>
        )}
      </main>

      {cadastroAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pagamento-cadastro-titulo"
        >
          <form
            onSubmit={salvarPagamento}
            noValidate={permiteVinculoCompra}
            className="flex max-h-[calc(100dvh-3rem)] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl"
          >
            <div className="flex items-center gap-3 px-6 py-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100">
                <PaymentsIcon className="text-blue-600" />
              </div>
              <div>
                <h2 id="pagamento-cadastro-titulo" className="text-lg font-semibold text-gray-900">
                  {pagamentoEmEdicao ? 'Atualizar pagamento' : 'Cadastrar pagamento'}
                </h2>
                <p className="text-sm text-gray-500">
                  {pagamentoEmEdicao
                    ? 'Altere os dados do pagamento selecionado'
                    : 'Preencha os dados do pagamento'}
                </p>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-2">
              {permiteVinculoCompra && (
                <div>
                  <label htmlFor="pagamento-vinculo" className="mb-1 block text-sm font-medium text-gray-700">
                    Compra <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="pagamento-vinculo"
                    value={vinculoId}
                    onChange={(event) => {
                      setVinculoId(event.target.value)
                      const vinculoSelecionado = vinculos.find(
                        (vinculo) => String(vinculo.id) === event.target.value
                      )
                      if (!pagamentoEmEdicao && vinculoSelecionado) {
                        setValor(String(vinculoSelecionado.valor))
                      }
                    }}
                    disabled={carregandoVinculos || vinculos.length === 0}
                    required
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
                  >
                    <option value="">
                      {carregandoVinculos
                        ? 'Carregando compras...'
                        : vinculos.length === 0
                          ? 'Nenhuma compra disponível'
                          : 'Selecione uma compra'}
                    </option>
                    {vinculos.map((vinculo) => {
                      const saldo = saldoParaPagamento(vinculo)
                      const semSaldo = exigeSaldo && saldo <= 0
                      return (
                        <option key={vinculo.id} value={vinculo.id} disabled={semSaldo}>
                          Compra #{vinculo.id}
                          {' · '}
                          {formatarData(vinculo.dataInicio)}
                          {' · '}
                          {formatarValor(saldo)}
                          {semSaldo ? ' · sem saldo disponível' : ''}
                        </option>
                      )
                    })}
                  </select>
                  {!carregandoVinculos && vinculos.length === 0 && (
                    <p className="mt-1 text-xs text-amber-700">
                      Não há compras disponíveis para pagamento.
                    </p>
                  )}
                  {vinculos.length > 0 && exigeSaldo && (
                    <p className="mt-1 text-xs text-gray-500">
                      O valor pode ser parcial e deve respeitar o saldo disponível para este pagamento.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="pagamento-cpf" className="mb-1 block text-sm font-medium text-gray-700">
                  CPF de quem está pagando (opcional)
                </label>
                <input
                  id="pagamento-cpf"
                  type="text"
                  value={cpf}
                  onChange={(event) => {
                    requisicaoCpf.current += 1
                    setCpf(formatarCpf(event.target.value))
                    setConsultandoCliente(false)
                    setErroCpf('')
                    setNome('')
                    setErroFormulario('')
                  }}
                  readOnly={pagamentoEmEdicao?.tipo === 'assinatura'}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={14}
                  aria-describedby="pagamento-cpf-ajuda"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 read-only:cursor-not-allowed read-only:bg-gray-100"
                  placeholder="000.000.000-00"
                />
                <p id="pagamento-cpf-ajuda" className="mt-1 text-xs text-gray-500">
                  {pagamentoEmEdicao?.tipo === 'assinatura'
                    ? 'O registro de contrato mantém os dados originais.'
                    : consultandoCliente
                      ? 'Consultando CPF...'
                      : 'Se o CPF estiver cadastrado, o nome será preenchido automaticamente.'}
                </p>
                {erroCpf && (
                  <p className="mt-1 text-sm text-amber-700" role="status">
                    {erroCpf} O pagamento pode ser cadastrado sem CPF.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="pagamento-nome" className="mb-1 block text-sm font-medium text-gray-700">
                  Nome do pagador
                </label>
                <input
                  id="pagamento-nome"
                  type="text"
                  value={nome}
                  readOnly
                  className="w-full rounded-md border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-600"
                  placeholder="Preenchido automaticamente ao localizar o CPF"
                />
              </div>

              <div>
                <label htmlFor="pagamento-valor" className="mb-1 block text-sm font-medium text-gray-700">
                  Valor <span className="text-red-600">*</span>
                </label>
                <input
                  id="pagamento-valor"
                  type="number"
                  value={valor}
                  onChange={(event) => setValor(event.target.value)}
                  min="0.01"
                  max={exigeSaldo ? saldoCompraSelecionada : undefined}
                  step="0.01"
                  required
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  placeholder="0,00"
                />
              </div>

              <div>
                <label htmlFor="pagamento-forma" className="mb-1 block text-sm font-medium text-gray-700">
                  Forma de pagamento <span className="text-red-600">*</span>
                </label>
                <select
                  id="pagamento-forma"
                  value={formaPagamento}
                  required
                  onChange={(event) => {
                    const formaSelecionada = FORMAS_PAGAMENTO.find(
                      (forma) => forma.valor === event.target.value
                    )
                    setFormaPagamento(formaSelecionada?.valor ?? '')
                  }}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="">Selecione a forma de pagamento</option>
                  {FORMAS_PAGAMENTO.map((forma) => (
                    <option key={forma.valor} value={forma.valor}>
                      {forma.rotulo}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pagamento-data" className="mb-1 block text-sm font-medium text-gray-700">
                  Data do pagamento <span className="text-red-600">*</span>
                </label>
                <input
                  id="pagamento-data"
                  type="date"
                  value={dataPagamento}
                  onChange={(event) => setDataPagamento(event.target.value)}
                  required
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {erroFormulario && (
                <p className="text-sm text-red-700" role="alert">
                  {erroFormulario}
                </p>
              )}
            </div>

            <div className="flex shrink-0 justify-end gap-3 border-t border-gray-200 bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={fecharCadastro}
                disabled={salvando}
                className="cursor-pointer rounded-md border border-gray-300 bg-white px-5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando || (permiteVinculoCompra && carregandoVinculos)}
                className="cursor-pointer rounded-md bg-[#2d5082] px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {salvando
                  ? 'Salvando...'
                  : pagamentoEmEdicao
                    ? 'Salvar alterações'
                    : 'Cadastrar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {pagamentoSelecionado && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pagamento-modal-titulo"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center gap-3 px-6 py-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100">
                <PaymentsIcon className="text-blue-600" />
              </div>
              <div>
                <h2 id="pagamento-modal-titulo" className="text-lg font-semibold text-gray-900">
                  Consulta do pagamento
                </h2>
                <p className="text-sm text-gray-500">Pagamento #{pagamentoSelecionado.id}</p>
              </div>
            </div>

            <dl className="space-y-4 px-6 py-6 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Nome do pagador</dt>
                <dd className="font-medium text-gray-800">{pagamentoSelecionado.nome ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">CPF do pagador</dt>
                <dd className="font-medium text-gray-800">
                  {pagamentoSelecionado.cpf ? formatarCpf(pagamentoSelecionado.cpf) : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Vínculo</dt>
                <dd className="font-medium text-gray-800">
                  {pagamentoSelecionado.tipo === 'avulso' ? 'Compra' : 'Contrato'} #
                  {pagamentoSelecionado.idCompra ?? pagamentoSelecionado.idContrato}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Valor</dt>
                <dd className="font-medium text-gray-800">{formatarValor(pagamentoSelecionado.valor)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Data</dt>
                <dd className="font-medium text-gray-800">
                  {pagamentoSelecionado.dataPagamento
                    ? formatarData(pagamentoSelecionado.dataPagamento)
                    : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Forma de pagamento</dt>
                <dd className="font-medium text-gray-800">
                  {FORMAS_PAGAMENTO.find((forma) => forma.valor === pagamentoSelecionado.formaPagamento)?.rotulo ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Status</dt>
                <dd>
                  <span
                    className={
                      pagamentoSelecionado.status === 'pago'
                        ? 'inline-flex rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800'
                        : 'inline-flex rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-800'
                    }
                  >
                    {pagamentoSelecionado.status === 'pago' ? 'Pago' : 'Cancelado'}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="flex justify-end bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setPagamentoSelecionado(null)}
                className="cursor-pointer rounded-md bg-[#2d5082] px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-800"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {pagamentoParaEstornar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="estorno-pagamento-titulo"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center gap-3 px-6 py-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100">
                <DeleteIcon className="text-red-600" sx={{ fontSize: 23 }} />
              </div>
              <div>
                <h2 id="estorno-pagamento-titulo" className="text-lg font-semibold text-gray-900">
                  Estornar pagamento
                </h2>
                <p className="text-sm text-gray-500">Confirmação de estorno</p>
              </div>
            </div>

            <div className="px-6 py-6">
              <p className="text-sm leading-6 text-gray-600">
                Deseja realmente estornar este pagamento?
              </p>
              <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                <p className="text-sm font-semibold text-gray-900">
                  Pagamento #{pagamentoParaEstornar.id} · {pagamentoParaEstornar.nome ?? 'Cliente não identificado'}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {pagamentoParaEstornar.cpf
                    ? formatarCpf(pagamentoParaEstornar.cpf)
                    : 'Sem CPF'}
                  {' · '}
                  {formatarValor(pagamentoParaEstornar.valor)}
                </p>
              </div>
              <p className="mt-3 text-xs text-gray-500">
                O pagamento será mantido no histórico e seu status será atualizado para cancelado.
              </p>
            </div>

            <div className="flex justify-end gap-3 bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setPagamentoParaEstornar(null)}
                disabled={estornando}
                className="cursor-pointer rounded-md border border-gray-300 bg-white px-5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEstorno}
                disabled={estornando}
                className="flex cursor-pointer items-center gap-2 rounded-md bg-red-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <DeleteIcon fontSize="small" />
                {estornando ? 'Estornando...' : 'Confirmar estorno'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

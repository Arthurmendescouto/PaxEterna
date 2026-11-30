import { useEffect, useState } from 'react'

import CadastroServicoModal from '../../components/servicos/CadastroServicoModal'
import type { Servico } from '../../types/servico'
import { atualizarServico, cadastrarServico, excluirServico, listarServicos } from '../../services/servicoService'
import { formatarValor } from '../../utils/formatadores'

import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import SearchIcon from '@mui/icons-material/Search'
import MedicalServicesIcon from '@mui/icons-material/MedicalServices'

type ServicosProps = {
  onVoltar?: () => void
}

const SERVICOS_POR_PAGINA = 10

export default function Servicos({ onVoltar }: ServicosProps) {
  const [servicos, setServicos] = useState<Servico[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const [consultaAberta, setConsultaAberta] = useState(false)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [consulta, setConsulta] = useState({ nome: '', descricao: '' })
  const [pagina, setPagina] = useState(1)

  const [cadastroAberto, setCadastroAberto] = useState(false)
  const [servicoEmEdicao, setServicoEmEdicao] = useState<Servico | null>(null)
  const [servicoParaExcluir, setServicoParaExcluir] = useState<Servico | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [erroExclusao, setErroExclusao] = useState('')
  const [mensagemSucesso, setMensagemSucesso] = useState('')

  /*
   * ==========================================================
   * CARREGAR SERVIÇOS
   * ==========================================================
   */
  useEffect(() => {
    let ativa = true
    listarServicos(consulta)
      .then((resultado) => { if (ativa) setServicos(resultado) })
      .catch((erroRequisicao: Error) => { if (ativa) setErro(erroRequisicao.message) })
      .finally(() => { if (ativa) setCarregando(false) })
    return () => { ativa = false }
  }, [consulta])

  const carregarConsulta = (filtros: typeof consulta) => {
    setCarregando(true)
    setErro('')
    setServicos([])
    setPagina(1)
    setConsulta(filtros)
  }

  /*
   * ==========================================================
   * PAGINAÇÃO
   * ==========================================================
   */
  const totalPaginas = Math.max(1, Math.ceil(servicos.length / SERVICOS_POR_PAGINA))
  const paginaAtual = Math.min(pagina, totalPaginas)
  const servicosDaPagina = servicos.slice(
    (paginaAtual - 1) * SERVICOS_POR_PAGINA,
    paginaAtual * SERVICOS_POR_PAGINA
  )

  /*
   * ==========================================================
   * CADASTRAR / EDITAR
   * ==========================================================
   */
  const handleSalvarServico = async (dados: Omit<Servico, 'id'>) => {
    if (servicoEmEdicao) {
      await atualizarServico(servicoEmEdicao.id, dados)
      setServicoEmEdicao(null)
    } else {
      await cadastrarServico(dados)
      setCadastroAberto(false)
    }
    carregarConsulta({ ...consulta })
    setMensagemSucesso('Operação realizada com sucesso!')
  }

  // [RF019] A API valida se o serviço ainda tem estoque antes de excluir.
  const confirmarExclusao = async () => {
    if (!servicoParaExcluir || excluindo) return

    setExcluindo(true)
    setErroExclusao('')
    try {
      await excluirServico(servicoParaExcluir.id)
      setServicos((atuais) => atuais.filter((servico) => servico.id !== servicoParaExcluir.id))
      setPagina(Math.min(paginaAtual, Math.max(1, Math.ceil((servicos.length - 1) / SERVICOS_POR_PAGINA))))
      setMensagemSucesso('Serviço excluído com sucesso!')
    } catch (erroRequisicao) {
      setErroExclusao(erroRequisicao instanceof Error
        ? erroRequisicao.message
        : 'Não foi possível excluir o serviço.')
    } finally {
      setExcluindo(false)
      setServicoParaExcluir(null)
    }
  }

  /*
   * ==========================================================
   * RENDERIZAÇÃO
   * ==========================================================
   */
  return (
    <div className="min-h-screen bg-slate-50">

      {/* CABEÇALHO */}
      <header className="bg-[#2d5082] text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/10">
              <MedicalServicesIcon />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Gerenciar Serviços</h1>
              <p className="text-sm text-blue-100">Cadastro e edição de serviços prestados</p>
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

      {/* CONTEÚDO */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">

        {/* PESQUISA + CADASTRO */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => setConsultaAberta(!consultaAberta)}
            aria-expanded={consultaAberta}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
          >
            <SearchIcon fontSize="small" />
            Consultar
          </button>

          <button
            type="button"
            onClick={() => setCadastroAberto(true)}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#2d5082] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-800"
          >
            <AddIcon fontSize="small" />
            Cadastrar Serviço
          </button>
        </div>

        {consultaAberta && (
          <form
            className="mb-6 flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault()
              carregarConsulta({ nome: nome.trim(), descricao: descricao.trim() })
            }}
          >
            <label className="flex flex-1 flex-col gap-1 text-sm font-medium text-gray-700">
              Nome
              <input
                type="search"
                value={nome}
                onChange={(event) => setNome(event.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <label className="flex flex-1 flex-col gap-1 text-sm font-medium text-gray-700">
              Descrição
              <input
                type="search"
                value={descricao}
                onChange={(event) => setDescricao(event.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <button
              type="submit"
              className="cursor-pointer rounded-md bg-[#2d5082] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-800"
            >
              Consultar
            </button>
          </form>
        )}

        {/* ERRO */}
        {erro && (
          <div className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {erro}
          </div>
        )}

        {erroExclusao && (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            <span>{erroExclusao}</span>
            <button type="button" onClick={() => setErroExclusao('')} aria-label="Fechar aviso de exclusão" className="cursor-pointer text-red-400 hover:text-red-600">
              ✕
            </button>
          </div>
        )}

        {/* QUANTIDADE */}
        {!carregando && !erro && (
          <p className="mb-3 text-sm text-gray-600">
            Exibindo <strong>{servicos.length}</strong> serviço(s)
          </p>
        )}

        {/* TABELA */}
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-gray-50 text-gray-800">
                <tr>
                  <th className="px-5 py-3 font-semibold">ID</th>
                  <th className="px-5 py-3 font-semibold">Nome</th>
                  <th className="px-5 py-3 font-semibold">Descrição</th>
                  <th className="px-5 py-3 font-semibold">Valor</th>
                  <th className="px-5 py-3 text-center font-semibold">Ações</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {servicosDaPagina.map((servico) => (
                  <tr key={servico.id} className="transition hover:bg-gray-50">
                    <td className="px-5 py-4 text-gray-600">{servico.id}</td>
                    <td className="px-5 py-4 font-medium text-gray-800">{servico.nome}</td>
                    <td className="max-w-[300px] truncate px-5 py-4 text-gray-600" title={servico.descricao}>
                      {servico.descricao || '—'}
                    </td>
                    <td className="px-5 py-4 text-gray-800">{formatarValor(servico.valor)}</td>
                    <td className="px-5 py-4">
                      <div className="flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setServicoEmEdicao(servico)}
                          title="Editar"
                          aria-label={`Editar serviço ${servico.nome}`}
                          className="cursor-pointer rounded-md px-3 py-1.5 text-green-600 transition hover:bg-green-50"
                        >
                          <EditIcon fontSize="small" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setServicoParaExcluir(servico)}
                          title="Deletar"
                          aria-label={`Deletar serviço ${servico.nome}`}
                          className="cursor-pointer rounded-md px-3 py-1.5 text-red-600 transition hover:bg-red-50"
                        >
                          <DeleteIcon fontSize="small" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* CARREGANDO / LISTA VAZIA / SEM RESULTADO */}
          {carregando ? (
            <p className="px-6 py-12 text-center text-sm text-gray-500">Carregando serviços...</p>
          ) : !erro && servicos.length === 0 && (
            <p className="px-6 py-12 text-center text-sm font-medium text-gray-700">
              Nenhum serviço encontrado!
            </p>
          )}
        </div>

        {/* PAGINAÇÃO */}
        {totalPaginas > 1 && (
          <div className="mt-4 flex items-center justify-end gap-2 text-sm">
            <button
              type="button"
              onClick={() => setPagina(paginaAtual - 1)}
              disabled={paginaAtual === 1}
              className="cursor-pointer rounded-md border border-gray-300 bg-white px-3 py-1.5 text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Anterior
            </button>
            <span className="text-gray-600">Página {paginaAtual} de {totalPaginas}</span>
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

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      {servicoParaExcluir && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-excluir-servico"
          aria-describedby="descricao-excluir-servico"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center gap-3 px-6 py-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100">
                <DeleteIcon className="text-red-600" />
              </div>
              <h2 id="titulo-excluir-servico" className="text-lg font-semibold text-gray-900">Excluir serviço</h2>
            </div>
            <div className="px-6 py-6">
              <p id="descricao-excluir-servico" className="text-sm leading-6 text-gray-600">
                Deseja realmente excluir este serviço?
              </p>
              <p className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-900">
                {servicoParaExcluir.nome}
              </p>
            </div>
            <div className="flex justify-end gap-3 bg-gray-50 px-6 py-4">
              <button
                type="button"
                autoFocus
                onClick={() => setServicoParaExcluir(null)}
                disabled={excluindo}
                className="cursor-pointer rounded-md border border-gray-300 bg-white px-5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarExclusao}
                disabled={excluindo}
                className="flex cursor-pointer items-center gap-2 rounded-md bg-red-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <DeleteIcon fontSize="small" />
                {excluindo ? 'Excluindo...' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE SUCESSO */}
      {mensagemSucesso && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center gap-3 px-6 py-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-100">
                <span className="text-xl font-bold text-green-600">✓</span>
              </div>
              <h2 className="text-lg font-semibold text-gray-900">Sucesso!</h2>
            </div>
            <div className="px-6 py-6">
              <p className="text-sm leading-6 text-gray-600">{mensagemSucesso}</p>
            </div>
            <div className="flex justify-end bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setMensagemSucesso('')}
                className="cursor-pointer rounded-md bg-[#2d5082] px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-800"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CADASTRO / EDIÇÃO */}
      {(cadastroAberto || servicoEmEdicao) && (
        <CadastroServicoModal
          servico={servicoEmEdicao ?? undefined}
          onClose={() => {
            setCadastroAberto(false)
            setServicoEmEdicao(null)
          }}
          onSave={handleSalvarServico}
        />
      )}
    </div>
  )
}

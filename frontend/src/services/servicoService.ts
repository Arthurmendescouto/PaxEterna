import type { Servico } from '../types/servico'

const API_URL = 'http://localhost:3001/api'

type ServicoBackend = {
  id_recurso: number
  nome: string
  descricao: string | null
  valor: string
}

function normalizarServico(s: ServicoBackend): Servico {
  return {
    id: s.id_recurso,
    nome: s.nome,
    descricao: s.descricao ?? '',
    valor: Number(s.valor),
  }
}

async function tratarErro(resposta: Response, mensagemPadrao: string): Promise<never> {
  let mensagem = mensagemPadrao
  try {
    const corpo = await resposta.json()
    mensagem = corpo.error ?? corpo.message ?? mensagemPadrao
  } catch { /* sem JSON */ }
  throw new Error(mensagem)
}

async function requisitar(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch {
    throw new Error('Não foi possível conectar ao servidor.')
  }
}

export async function listarServicos({ nome = '', descricao = '' } = {}): Promise<Servico[]> {
  const parametros = new URLSearchParams()
  if (nome) parametros.set('nome', nome)
  if (descricao) parametros.set('descricao', descricao)
  const query = parametros.toString()

  const resposta = await requisitar(
    `${API_URL}/servicos${query ? `?${query}` : ''}`,
    { cache: 'no-store' }
  ).catch(() => {
    throw new Error('Erro de conexão. Tente novamente mais tarde.')
  })
  if (!resposta.ok) return tratarErro(resposta, 'Não foi possível carregar os serviços.')
  const servicos: ServicoBackend[] = await resposta.json()
  return servicos.map(normalizarServico)
}

export async function cadastrarServico(dados: Omit<Servico, 'id'>): Promise<Servico> {
  const resposta = await requisitar(`${API_URL}/servicos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  })
  if (!resposta.ok) return tratarErro(resposta, 'Não foi possível cadastrar o serviço.')
  const { servico } = await resposta.json()
  return normalizarServico(servico)
}

export async function atualizarServico(id: number, dados: Omit<Servico, 'id'>): Promise<Servico> {
  const resposta = await requisitar(`${API_URL}/servicos/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  })
  if (!resposta.ok) return tratarErro(resposta, 'Não foi possível atualizar o serviço.')
  const { servico } = await resposta.json()
  return normalizarServico(servico)
}

export async function excluirServico(id: number): Promise<void> {
  const resposta = await requisitar(`${API_URL}/servicos/${id}`, { method: 'DELETE' })
  if (!resposta.ok) return tratarErro(resposta, 'Não foi possível excluir o serviço.')
}

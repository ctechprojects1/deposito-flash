import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchSolicitacoes,
  fetchSolicitacao,
  iniciarSeparacao,
  pausarSeparacao,
  atualizarItemSeparacao,
  finalizarSeparacao,
  reabrirSeparacao,
  abrirDocumentoSolicitacao,
  dividirItemSeparacao,
  excluirSeparacao,
} from "../services/api";
import { useAuth } from "../AuthContext";
import { refProduto } from "../refProduto";
import { esc, imprimirLista } from "../imprimirLista";
import useAutoRefresh from "../hooks/useAutoRefresh";

// Intervalo da atualização automática (sem F5).
const INTERVALO_FILA = 15000;
const INTERVALO_CHECKLIST = 10000;

const horaAgora = () => new Date().toLocaleTimeString("pt-BR");

const STATUS = {
  pendente: { rotulo: "Aguardando", cor: "bg-amber-100 text-amber-800" },
  em_separacao: { rotulo: "Em separação", cor: "bg-sky-100 text-sky-800" },
  pausada: { rotulo: "Pausada", cor: "bg-slate-200 text-slate-700" },
  concluida: { rotulo: "Finalizada", cor: "bg-emerald-100 text-emerald-800" },
  cancelada: { rotulo: "Excluída", cor: "bg-rose-100 text-rose-700" },
};

const FILTROS = [
  { id: "abertas", rotulo: "Abertas", status: "pendente,em_separacao,pausada" },
  { id: "concluidas", rotulo: "Finalizadas", status: "concluida" },
  { id: "excluidas", rotulo: "Excluídas", status: "cancelada" },
];

// Motivos prontos para excluir uma separação (chips) — complementa com texto.
const MOTIVOS_EXCLUSAO = [
  "Solicitação duplicada",
  "Pedido cancelado pelo cliente",
  "Enviada por engano",
  "Documento/nota errada",
  "Outro",
];

const TIPOS = { pedido: "Pedido", nfe: "NF-e", documento_interno: "Doc. interno", lista: "Lista TXT", shopee: "Vendas Shopee", tiktok: "Vendas TikTok" };

/**
 * Painel do Separador: fila de solicitações + checklist de separação.
 * Iniciar / pausar / retomar enquanto não finalizar; reabrir só com admin.
 */
export default function PickerDashboard() {
  const [filtro, setFiltro] = useState("abertas");
  const [lista, setLista] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const [abertaId, setAbertaId] = useState(null);
  const [atualizadoEm, setAtualizadoEm] = useState(null);

  // silencioso = atualização automática: não pisca a tela nem mostra erro.
  const carregar = useCallback(async (silencioso = false) => {
    if (!silencioso) {
      setCarregando(true);
      setErro(null);
    }
    try {
      const f = FILTROS.find((x) => x.id === filtro);
      setLista(await fetchSolicitacoes(f.status));
      setAtualizadoEm(horaAgora());
      if (silencioso) setErro(null);
    } catch (e) {
      if (!silencioso) setErro("Não foi possível carregar as solicitações.");
      else throw e;
    } finally {
      if (!silencioso) setCarregando(false);
    }
  }, [filtro]);

  useEffect(() => {
    if (!abertaId) carregar();
  }, [carregar, abertaId]);

  useAutoRefresh(() => carregar(true), INTERVALO_FILA, !abertaId);

  if (abertaId) {
    return <Checklist id={abertaId} onVoltar={() => setAbertaId(null)} />;
  }

  return (
    <div className="mx-auto max-w-5xl px-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-slate-800">Painel do Separador</h1>
        <div className="flex items-center gap-2">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFiltro(f.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                filtro === f.id
                  ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-indigo-200"
                  : "bg-white text-slate-600 shadow-sm hover:bg-slate-50"
              }`}
            >
              {f.rotulo}
            </button>
          ))}
          <button onClick={() => carregar()} className="btn-ghost">Atualizar</button>
        </div>
      </header>

      <AutoInfo hora={atualizadoEm} />

      {erro && <div className="mb-4 rounded-xl bg-rose-100 p-3 text-sm text-rose-800">{erro}</div>}

      {carregando ? (
        <div className="flex h-48 items-center justify-center text-slate-500">Carregando solicitações...</div>
      ) : lista.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
          {filtro === "abertas" ? "Nenhuma solicitação aguardando separação." : "Nenhuma separação finalizada."}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((s) => (
            <CardSolicitacao key={s.id} s={s} onAbrir={() => setAbertaId(s.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

function CardSolicitacao({ s, onAbrir }) {
  const st = STATUS[s.status] ?? { rotulo: s.status, cor: "bg-slate-100 text-slate-600" };
  const pct = s.total_itens ? Math.round((s.itens_retirados / s.total_itens) * 100) : 0;

  return (
    <button onClick={onAbrir} className="card-nuvem block p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-bold text-slate-700">#{s.id}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cor}`}>{st.rotulo}</span>
      </div>
      <div className="truncate text-sm font-semibold text-slate-800">{s.destino}</div>
      <div className="mt-0.5 text-xs text-slate-500">
        {s.tipo_documento && `${TIPOS[s.tipo_documento] || s.tipo_documento} `}
        {s.numero_documento && `nº ${s.numero_documento} · `}
        {s.criada_em}
      </div>
      <div className="mt-1 text-xs text-slate-500">
        Solicitante: {s.solicitante}
        {s.separador && ` · Separador: ${s.separador}`}
      </div>
      {s.status === "cancelada" && (
        <div className="mt-2 rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-700">
          Excluída por {s.excluida_por} em {s.excluida_em}: {s.motivo_exclusao}
        </div>
      )}

      <div className="mt-3">
        <div className="mb-1 flex justify-between text-xs text-slate-500">
          <span>
            {s.itens_retirados} de {s.total_itens} resolvido(s)
            {s.itens_nao_separados > 0 && <span className="ml-1 font-semibold text-amber-700">· {s.itens_nao_separados} não sep.</span>}
            {s.itens_na_loja > 0 && <span className="ml-1 font-semibold text-sky-700">· {s.itens_na_loja} na loja</span>}
          </span>
          <span>{pct}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </button>
  );
}

function Checklist({ id, onVoltar }) {
  const { hasPerm } = useAuth();
  const [s, setS] = useState(null);
  const [ocupado, setOcupado] = useState(null); // texto da tela de espera
  const [itemOcupado, setItemOcupado] = useState(null);
  const [erro, setErro] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [atualizadoEm, setAtualizadoEm] = useState(null);
  const [excluindo, setExcluindo] = useState(false);
  const [finalizandoPendentes, setFinalizandoPendentes] = useState(false);

  // Cada ação do usuário muda a "versão": uma atualização automática que
  // saiu antes da ação é descartada, pra não sobrescrever o que ele acabou de fazer.
  const versao = useRef(0);
  const ocupadoRef = useRef(false);
  ocupadoRef.current = !!ocupado || itemOcupado !== null;

  const carregar = useCallback(async () => {
    try {
      setS(await fetchSolicitacao(id));
      setAtualizadoEm(horaAgora());
    } catch {
      setErro("Não foi possível carregar a solicitação.");
    }
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useAutoRefresh(async () => {
    if (ocupadoRef.current) return;
    const v = versao.current;
    const dados = await fetchSolicitacao(id);
    if (v !== versao.current || ocupadoRef.current) return;
    setS(dados);
    setAtualizadoEm(horaAgora());
  }, INTERVALO_CHECKLIST);

  async function executar(texto, fn) {
    versao.current++;
    setErro(null);
    setAviso(null);
    setOcupado(texto);
    try {
      await fn();
    } catch (e) {
      setErro(e?.response?.data?.message || "Não foi possível concluir a ação.");
      await carregar();
    } finally {
      setOcupado(null);
    }
  }

  async function alterarItem(item, payload) {
    versao.current++;
    setErro(null);
    setItemOcupado(item.item_id);
    try {
      setS(await atualizarItemSeparacao(id, item.item_id, payload));
    } catch (e) {
      setErro(e?.response?.data?.message || "Não foi possível atualizar o item.");
    } finally {
      setItemOcupado(null);
    }
  }

  async function dividirItem(item) {
    versao.current++;
    setErro(null);
    setAviso(null);
    setItemOcupado(item.item_id);
    try {
      const r = await dividirItemSeparacao(id, item.item_id);
      setS(r.data);
      setAviso(r.message);
    } catch (e) {
      setErro(e?.response?.data?.message || "Não foi possível dividir o item.");
    } finally {
      setItemOcupado(null);
    }
  }

  if (!s) {
    return (
      <div className="mx-auto max-w-4xl px-4">
        {erro ? (
          <div className="rounded-xl bg-rose-100 p-3 text-sm text-rose-800">{erro}</div>
        ) : (
          <div className="flex h-48 items-center justify-center text-slate-500">Carregando...</div>
        )}
      </div>
    );
  }

  const st = STATUS[s.status] ?? { rotulo: s.status, cor: "bg-slate-100 text-slate-600" };
  const emSeparacao = s.status === "em_separacao";
  const concluida = s.status === "concluida";
  const tudoMarcado = s.total_itens > 0 && s.itens_retirados === s.total_itens;

  return (
    <div className="mx-auto max-w-4xl px-4 pb-8">
      {ocupado && <Carregando titulo={ocupado} />}

      <button onClick={onVoltar} className="mb-3 text-sm font-medium text-indigo-600 hover:underline">
        ← Voltar para a fila
      </button>

      <div className="card-nuvem mb-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-slate-800">Solicitação #{s.id}</h1>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cor}`}>{st.rotulo}</span>
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-700">{s.destino}</div>
            <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
              {s.tipo_documento && (
                <span>{TIPOS[s.tipo_documento] || s.tipo_documento}{s.numero_documento && ` nº ${s.numero_documento}`}</span>
              )}
              <span>Criada {s.criada_em} por {s.solicitante}</span>
              {s.separador && <span>Separador: {s.separador}</span>}
              {s.iniciada_em && <span>Iniciada {s.iniciada_em}</span>}
              {s.finalizada_em && <span>Finalizada {s.finalizada_em}</span>}
              {s.reaberta_em && <span>Reaberta {s.reaberta_em} por {s.reaberta_por}</span>}
            </div>
            {s.observacao && <div className="mt-2 whitespace-pre-line rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{s.observacao}</div>}
            {s.status === "cancelada" && (
              <div className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
                <strong>Excluída</strong> por {s.excluida_por} em {s.excluida_em}. Motivo: {s.motivo_exclusao}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost text-sm" onClick={() => imprimirSeparacao(s)}>
              🖨️ Imprimir lista
            </button>
            {s.tem_documento && (
              <button
                className="btn-ghost text-sm"
                onClick={() => abrirDocumentoSolicitacao(id).catch(() => setErro("Não foi possível abrir o documento."))}
              >
                Ver documento
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span>
              {s.itens_retirados} de {s.total_itens} resolvido(s)
              {s.itens_nao_separados > 0 && <span className="ml-1 font-semibold text-amber-700">· {s.itens_nao_separados} não separado(s)</span>}
              {s.itens_na_loja > 0 && <span className="ml-1 font-semibold text-sky-700">· {s.itens_na_loja} separado(s) na loja</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all"
              style={{ width: `${s.total_itens ? (s.itens_retirados / s.total_itens) * 100 : 0}%` }}
            />
          </div>
        </div>
      </div>

      <AutoInfo hora={atualizadoEm} />

      {erro && <div className="mb-4 rounded-xl bg-rose-100 p-3 text-sm text-rose-800">{erro}</div>}
      {aviso && <div className="mb-4 rounded-xl bg-emerald-100 p-3 text-sm text-emerald-800">{aviso}</div>}

      {!emSeparacao && !concluida && (
        <div className="mb-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-800">
          {s.status === "pausada" ? "Separação pausada. Retome para continuar marcando os itens." : "Inicie a separação para marcar os itens."}
        </div>
      )}

      <div className="card-nuvem mb-4 divide-y divide-slate-100">
        {s.itens.map((it) => (
          <ItemSeparacao
            key={it.item_id}
            item={it}
            editavel={emSeparacao}
            ocupado={itemOcupado === it.item_id}
            concluida={concluida}
            onAlterar={(payload) => alterarItem(it, payload)}
            onDividir={() => dividirItem(it)}
          />
        ))}
      </div>

      {excluindo && (
        <ExcluirSeparacaoModal
          id={id}
          onCancelar={() => setExcluindo(false)}
          onExcluida={(r) => {
            setExcluindo(false);
            setS(r.data);
            setAviso(r.message);
          }}
        />
      )}

      {finalizandoPendentes && (
        <FinalizarComPendentesModal
          id={id}
          pendentes={s.total_itens - s.itens_retirados}
          onCancelar={() => setFinalizandoPendentes(false)}
          onFinalizada={(r) => {
            versao.current++;
            setFinalizandoPendentes(false);
            setS(r.data);
            setAviso(r.message);
          }}
        />
      )}

      {/* Ações */}
      <div className="card-nuvem sticky bottom-4 flex flex-wrap items-center justify-end gap-3 p-4">
        {hasPerm("excluir_separacoes") && !concluida && s.status !== "cancelada" && (
          <button
            onClick={() => setExcluindo(true)}
            className="mr-auto inline-flex items-center rounded-full border border-rose-200 bg-white px-4 py-2 text-sm font-semibold text-rose-600 transition hover:bg-rose-50"
          >
            Excluir separação
          </button>
        )}
        {s.status === "pendente" && (
          <button className="btn-nuvem" onClick={() => executar("Iniciando separação...", async () => setS(await iniciarSeparacao(id)))}>
            Iniciar separação
          </button>
        )}
        {s.status === "pausada" && (
          <button className="btn-nuvem" onClick={() => executar("Retomando separação...", async () => setS(await iniciarSeparacao(id)))}>
            Retomar separação
          </button>
        )}
        {emSeparacao && (
          <>
            <button className="btn-ghost" onClick={() => executar("Pausando...", async () => setS(await pausarSeparacao(id)))}>
              Pausar
            </button>
            <button
              className="btn-ok"
              disabled={s.total_itens === 0}
              title={tudoMarcado ? "" : "Ainda há itens pendentes: dá para finalizar informando o motivo"}
              onClick={() => {
                if (!tudoMarcado) {
                  setFinalizandoPendentes(true);
                  return;
                }
                const semBaixa = (s.itens_nao_separados || 0) + (s.itens_na_loja || 0);
                const aviso = semBaixa
                  ? `

${semBaixa} item(ns) marcado(s) como NÃO separado(s) ou separado(s) na loja ficam registrados com o motivo e não têm baixa no depósito.`
                  : "";
                if (!window.confirm(`Finalizar a separação? O estoque dos itens retirados será baixado e só um administrador poderá reabrir.${aviso}`)) return;
                executar("Finalizando e baixando o estoque...", async () => {
                  const r = await finalizarSeparacao(id);
                  setS(r.data);
                  setAviso(r.message || "Separação finalizada.");
                });
              }}
            >
              Finalizar separação
            </button>
          </>
        )}
        {concluida && hasPerm("admin") && (
          <button
            className="btn-nuvem"
            onClick={() => {
              if (!window.confirm("Reabrir esta separação? As quantidades baixadas voltam para o estoque.")) return;
              executar("Reabrindo separação...", async () => {
                const r = await reabrirSeparacao(id);
                setS(r.data);
                setAviso(r.message || "Separação reaberta.");
              });
            }}
          >
            Reabrir separação
          </button>
        )}
        {concluida && !hasPerm("admin") && (
          <span className="text-sm text-slate-500">Separação finalizada. Para reabrir, fale com um administrador.</span>
        )}
      </div>
    </div>
  );
}

// Item que saiu do estoque da loja (fora do sistema): conta como "não separado"
// (sem baixa no depósito), mas aparece como resolvido.
const SEPARADO_NA_LOJA = "Separado na loja";
const naLoja = (item) => item.nao_separado && (item.motivo_nao_separado || "").startsWith(SEPARADO_NA_LOJA);

/**
 * Lista da separação para imprimir/PDF, a qualquer momento (ex.: a lista da
 * aba Vendas se perdeu): itens na ordem dos endereços, com quanto retirar.
 */
function imprimirSeparacao(s) {
  const natural = (a, b) => String(a || "~").localeCompare(String(b || "~"), "pt-BR", { numeric: true, sensitivity: "base" });
  const itens = [...s.itens].sort((a, b) => natural(a.endereco, b.endereco) || natural(a.produto, b.produto));
  const tipo = TIPOS[s.tipo_documento] || s.tipo_documento || "";
  let h = `<h1>Separação #${s.id}${tipo ? ` — ${esc(tipo)}` : ""}</h1><div class="sub">${esc(s.destino || "")} · ${s.total_itens} item(ns) · criada ${esc(
    s.criada_em || ""
  )} · impressa em ${esc(new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }))}</div>`;
  for (const it of itens) {
    const ref = refProduto(it);
    const anuncio = (it.skus_venda || []).filter((x) => x !== it.sku && x !== it.codigo_microvix);
    const codigos = [`cód. ${it.codigo_microvix}`, ref && `ref. ${ref}`, ...anuncio.map((x) => `SKU anúncio ${x}`)].filter(Boolean).join(" · ");
    const situacao = it.retirado ? " · <b>já retirado</b>" : it.nao_separado ? ` · <span class="alerta">não separado: ${esc(it.motivo_nao_separado || "")}</span>` : "";
    h += `<div class="linha"><div class="caixa"></div><div class="corpo"><div class="nome">${esc(it.produto || it.descricao_documento)}</div><div class="meta forte">${
      it.endereco ? esc(it.endereco) : '<span class="alerta">SEM ENDEREÇO</span>'
    }</div><div class="meta">${esc(codigos)}${situacao}</div></div><div class="qtd">${it.quantidade_solicitada}</div></div>`;
  }
  if (s.observacao) {
    h += `<div class="grupo" style="background:#c62828">Observação</div><div class="meta" style="white-space:pre-line;font-size:12px;color:#1e293b">${esc(s.observacao)}</div>`;
  }
  imprimirLista(`Separação #${s.id}`, h);
}

// Motivos prontos para finalizar com itens pendentes (chips) — "Outro" pede texto.
const MOTIVOS_PENDENTES = [
  "Pedido cancelado",
  "Item não encontrado",
  "Falha no sistema",
  "Outro",
];

// Motivos prontos para "não separado" (chips) — "Outro" pede texto.
const MOTIVOS_NAO_SEPARADO = [
  SEPARADO_NA_LOJA,
  "Sem estoque no depósito",
  "Não encontrado no endereço",
  "Enviado incorretamente na solicitação",
  "Produto avariado",
  "Outro",
];

function ItemSeparacao({ item, editavel, ocupado, concluida, onAlterar, onDividir }) {
  const marcado = item.retirado;
  const naoSep = item.nao_separado;
  const loja = naLoja(item);
  const localEscolhido = item.locais.find((l) => l.location_id === item.location_id);
  const semSaldo = !concluida && !naoSep && localEscolhido && localEscolhido.quantidade < item.quantidade_solicitada;
  const semEndereco = !item.location_id;

  const [justificando, setJustificando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [detalhe, setDetalhe] = useState("");

  function abrirJustificativa() {
    setMotivo(semEndereco ? "Sem estoque no depósito" : "");
    setDetalhe("");
    setJustificando(true);
  }

  function confirmarNaoSeparado() {
    const texto = motivo === "Outro" ? detalhe.trim() : [motivo, detalhe.trim()].filter(Boolean).join(" — ");
    if (!texto) return;
    onAlterar({ nao_separado: true, motivo_nao_separado: texto });
    setJustificando(false);
  }

  const podeConfirmar = motivo && (motivo !== "Outro" || detalhe.trim());

  return (
    <div className={`p-3 transition ${marcado ? "bg-emerald-50/60" : loja ? "bg-sky-50/70" : naoSep ? "bg-amber-50/70" : ""} ${ocupado ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={!editavel || ocupado || (semEndereco && !marcado)}
          onClick={() => {
            // Marcar com mais do que o endereço tem travaria a finalização (a baixa não deixa saldo negativo).
            if (!marcado && semSaldo) {
              window.alert(
                `O sistema só tem ${localEscolhido.quantidade} neste endereço e o pedido é ${item.quantidade_solicitada}.\n\n` +
                  `Use "Completar com outro endereço" ou "Retirei só ${localEscolhido.quantidade}".\n` +
                  "Se na prateleira tinha mais, corrija o saldo do endereço no Mapa antes de marcar."
              );
              return;
            }
            onAlterar({ retirado: !marcado });
          }}
          title={
            semEndereco && !marcado
              ? "Sem endereço com estoque: escolha um endereço ou marque como não separado"
              : marcado
                ? "Desmarcar"
                : "Marcar como retirado"
          }
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition disabled:cursor-not-allowed ${
            marcado
              ? "border-emerald-500 bg-gradient-to-r from-emerald-400 to-teal-500 text-white"
              : loja
                ? "border-sky-500 bg-gradient-to-r from-sky-400 to-indigo-500 text-white"
                : naoSep
                ? "border-amber-400 bg-gradient-to-r from-amber-300 to-orange-400 text-white"
                : "border-slate-300 bg-white disabled:bg-slate-100"
          }`}
        >
          {(marcado || loja) && (
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          )}
          {naoSep && !loja && <span className="text-sm font-black leading-none">!</span>}
        </button>

        <div className="min-w-0 flex-1">
          <div className={`truncate text-sm font-medium ${marcado ? "text-slate-500 line-through" : naoSep ? "text-slate-500" : "text-slate-800"}`}>
            {item.produto || item.descricao_documento}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-400">cód. {item.codigo_microvix}</span>
            {refProduto(item) && <span className="font-mono text-xs text-slate-500">ref. {refProduto(item)}</span>}
            {(item.skus_venda || [])
              .filter((sku) => sku !== item.sku && sku !== item.codigo_microvix)
              .map((sku) => (
                <span key={sku} className="rounded-full bg-orange-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-orange-700" title="SKU do anúncio (planilha de vendas)">
                  SKU anúncio {sku}
                </span>
              ))}
            {item.partes > 1 && (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-600">
                parte {item.parte} de {item.partes}
              </span>
            )}
          </div>
          {naoSep && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              {loja ? (
                <>
                  <span className="rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-800">Separado na loja</span>
                  <span className="text-sky-800">
                    {item.motivo_nao_separado.slice(SEPARADO_NA_LOJA.length).replace(/^\s*—\s*/, "") || "sem baixa no depósito"}
                  </span>
                </>
              ) : (
                <>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">Não separado</span>
                  <span className="text-amber-800">{item.motivo_nao_separado}</span>
                </>
              )}
              {editavel && (
                <button onClick={() => onAlterar({ nao_separado: false })} disabled={ocupado} className="font-semibold text-indigo-600 hover:underline">
                  desfazer
                </button>
              )}
            </div>
          )}
          {editavel && !marcado && !naoSep && !justificando && (
            <div className="mt-1 flex flex-wrap gap-3">
              <button onClick={abrirJustificativa} disabled={ocupado} className="text-xs font-semibold text-amber-700 hover:underline">
                Não encontrado / não separar
              </button>
              <button
                onClick={() => onAlterar({ nao_separado: true, motivo_nao_separado: SEPARADO_NA_LOJA })}
                disabled={ocupado}
                title="O item saiu do estoque da loja: não baixa nada do depósito"
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                Separado na loja
              </button>
            </div>
          )}
        </div>

        <div className="w-44">
          <div className="text-[11px] text-slate-500">Endereço</div>
          {editavel && !marcado && !naoSep && item.locais.length > 0 ? (
            <select
              value={item.location_id ?? ""}
              disabled={ocupado}
              onChange={(e) => onAlterar({ location_id: e.target.value ? Number(e.target.value) : null })}
              className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-200"
            >
              {!item.location_id && <option value="">Escolha...</option>}
              {item.locais.map((l) => (
                <option key={l.location_id} value={l.location_id}>
                  {l.nome} ({l.quantidade})
                </option>
              ))}
            </select>
          ) : (
            <div className="text-sm font-bold text-indigo-700">{item.endereco || "—"}</div>
          )}
          {semEndereco && !naoSep && !concluida && item.locais.length === 0 && (
            <div className="mt-0.5 text-[11px] font-semibold text-rose-600">sem estoque no depósito</div>
          )}
          {semEndereco && !naoSep && !concluida && item.locais.some((l) => l.cd) && (
            <div className="mt-0.5 text-[11px] font-semibold text-sky-700">tem em outro CD daqui: escolha na lista</div>
          )}
          {semSaldo && <div className="mt-0.5 text-[11px] text-amber-600">saldo {localEscolhido.quantidade} no endereço</div>}
          {semSaldo && editavel && !marcado && (
            <button
              onClick={onDividir}
              disabled={ocupado}
              className="mt-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-1 text-[11px] font-bold text-white shadow-md shadow-orange-500/30 transition hover:-translate-y-0.5 disabled:opacity-60"
            >
              Completar com outro endereço
            </button>
          )}
          {/* O endereço tem menos que o pedido: sai o que tem, o resto fica registrado como faltando. */}
          {semSaldo && editavel && localEscolhido.quantidade > 0 && (
            <button
              onClick={() => {
                if (
                  window.confirm(
                    `Retirar só ${localEscolhido.quantidade} de ${item.quantidade_solicitada}?\n\nSai ${localEscolhido.quantidade} deste endereço e os outros ${
                      item.quantidade_solicitada - localEscolhido.quantidade
                    } ficam como NÃO separados ("faltou no endereço"), sem baixa.`
                  )
                )
                  onAlterar({ retirado_parcial: localEscolhido.quantidade });
              }}
              disabled={ocupado}
              className="mt-1 block text-[11px] font-bold text-amber-700 hover:underline"
            >
              Retirei só {localEscolhido.quantidade}
            </button>
          )}
        </div>

        <div className="w-16 text-right">
          <div className="text-[11px] text-slate-500">{concluida ? "baixado" : "retirar"}</div>
          <div className={`text-lg font-extrabold ${naoSep ? "text-slate-400 line-through" : "text-slate-800"}`}>
            {concluida ? item.quantidade_separada : item.quantidade_solicitada}
          </div>
          {item.quantidade_documento > 0 && item.quantidade_documento !== item.quantidade_solicitada && (
            <div className="text-[11px] text-slate-400">nota: {item.quantidade_documento}</div>
          )}
        </div>
      </div>

      {/* Justificativa de "não separado" */}
      {justificando && (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3">
          <div className="mb-2 text-xs font-bold text-amber-800">Por que este item não será separado?</div>
          <div className="flex flex-wrap gap-1.5">
            {MOTIVOS_NAO_SEPARADO.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMotivo(m)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  motivo === m
                    ? "bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-orange-500/30"
                    : "bg-white text-slate-600 shadow-sm hover:bg-amber-100"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <input
            value={detalhe}
            onChange={(e) => setDetalhe(e.target.value)}
            maxLength={200}
            placeholder={motivo === "Outro" ? "Descreva o motivo (obrigatório)" : "Observação (opcional)"}
            className="mt-2 w-full rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button onClick={() => setJustificando(false)} className="btn-ghost px-3 py-1.5 text-xs">Cancelar</button>
            <button
              onClick={confirmarNaoSeparado}
              disabled={!podeConfirmar || ocupado}
              className="rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-1.5 text-xs font-bold text-white shadow-md shadow-orange-500/30 disabled:cursor-not-allowed disabled:from-slate-300 disabled:to-slate-300 disabled:shadow-none"
            >
              Marcar como não separado
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Finalizar com itens pendentes: motivo obrigatório; os pendentes ficam como "não separado", sem baixa. */
function FinalizarComPendentesModal({ id, pendentes, onCancelar, onFinalizada }) {
  const [motivo, setMotivo] = useState("");
  const [detalhe, setDetalhe] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);

  const texto = motivo === "Outro" ? detalhe.trim() : [motivo, detalhe.trim()].filter(Boolean).join(" — ");
  const valido = motivo && (motivo !== "Outro" || detalhe.trim().length >= 5);

  async function confirmar() {
    if (!valido) return;
    setEnviando(true);
    setErro(null);
    try {
      onFinalizada(await finalizarSeparacao(id, texto));
    } catch (e) {
      setErro(e?.response?.data?.message || "Não foi possível finalizar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onCancelar}>
      <div className="card-nuvem w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-extrabold text-slate-800">Finalizar com {pendentes} item(ns) pendente(s)</h2>
        <p className="mt-1 text-sm text-slate-500">
          Os itens retirados têm baixa normalmente. Os pendentes ficam registrados como não separados, com o motivo abaixo,
          e não baixam nada do estoque. Só um administrador poderá reabrir.
        </p>

        <div className="mt-4 text-sm font-semibold text-slate-700">
          Motivo <span className="text-rose-500">*</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {MOTIVOS_PENDENTES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMotivo(m)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                motivo === m
                  ? "bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-orange-500/30"
                  : "bg-slate-100 text-slate-600 hover:bg-amber-50"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <textarea
          value={detalhe}
          onChange={(e) => setDetalhe(e.target.value)}
          rows={3}
          maxLength={150}
          placeholder={motivo === "Outro" ? "Descreva o motivo (obrigatório)" : "Detalhes (opcional)"}
          className="input-nuvem mt-2"
        />
        {erro && <div className="mt-2 rounded-xl bg-rose-100 p-2 text-sm text-rose-800">{erro}</div>}

        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onCancelar} className="btn-ghost">Cancelar</button>
          <button onClick={confirmar} disabled={!valido || enviando} className="btn-ok">
            {enviando ? "Finalizando..." : "Finalizar mesmo assim"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Excluir separação: motivo obrigatório (chip + texto). */
function ExcluirSeparacaoModal({ id, onCancelar, onExcluida }) {
  const [motivo, setMotivo] = useState("");
  const [detalhe, setDetalhe] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);

  const texto = motivo === "Outro" ? detalhe.trim() : [motivo, detalhe.trim()].filter(Boolean).join(" — ");
  const valido = motivo && (motivo !== "Outro" || detalhe.trim().length >= 5);

  async function confirmar() {
    if (!valido) return;
    setEnviando(true);
    setErro(null);
    try {
      onExcluida(await excluirSeparacao(id, texto));
    } catch (e) {
      setErro(e?.response?.data?.message || "Não foi possível excluir.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onCancelar}>
      <div className="card-nuvem w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-extrabold text-slate-800">Excluir separação #{id}</h2>
        <p className="mt-1 text-sm text-slate-500">
          Ela sai da fila e fica em "Excluídas" com o motivo, quem excluiu e quando. Nada é baixado do estoque.
        </p>

        <div className="mt-4 text-sm font-semibold text-slate-700">
          Motivo <span className="text-rose-500">*</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {MOTIVOS_EXCLUSAO.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMotivo(m)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                motivo === m
                  ? "bg-gradient-to-r from-rose-500 to-red-600 text-white shadow-md shadow-rose-500/30"
                  : "bg-slate-100 text-slate-600 hover:bg-rose-50"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <textarea
          value={detalhe}
          onChange={(e) => setDetalhe(e.target.value)}
          rows={3}
          maxLength={200}
          placeholder={motivo === "Outro" ? "Descreva o motivo (obrigatório)" : "Detalhes (opcional)"}
          className="input-nuvem mt-2"
        />
        {erro && <div className="mt-2 rounded-xl bg-rose-100 p-2 text-sm text-rose-800">{erro}</div>}

        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onCancelar} className="btn-ghost">Cancelar</button>
          <button
            onClick={confirmar}
            disabled={!valido || enviando}
            className="inline-flex items-center rounded-full bg-gradient-to-r from-rose-500 to-red-600 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-rose-500/30 transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:from-slate-300 disabled:to-slate-300 disabled:shadow-none"
          >
            {enviando ? "Excluindo..." : "Excluir separação"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Carregando({ titulo }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/70 backdrop-blur-sm">
      <div className="card-nuvem flex flex-col items-center gap-3 px-8 py-6 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-500" />
        <div className="font-bold text-slate-800">{titulo}</div>
      </div>
    </div>
  );
}

/** "Atualização automática · 14:32:05" — mostra que a tela está viva. */
function AutoInfo({ hora }) {
  if (!hora) return null;
  return (
    <div className="mb-3 flex items-center gap-2 text-xs text-slate-400">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      Atualização automática · {hora}
    </div>
  );
}

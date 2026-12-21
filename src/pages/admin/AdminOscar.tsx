import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Trophy, Lock, Globe } from "lucide-react";
import { AdminOscarNominees } from "./AdminOscarNominees";
import { oscarPhase, oscarPhaseLabel } from "@/lib/oscarEvent";

type Edition = { id: string; year: number; ceremony_date: string | null; mode: string; status: string; locks_at: string | null };
type Category = { id: string; name: string; sort_order: number; is_major: boolean; nominee_type: string };

const modes = [
  { id: "predictions", label: "Esquenta", hint: "Palpites livres em qualquer filme do ano." },
  { id: "official", label: "Valendo", hint: "Só os indicados oficiais. Quem já tem cédula recebe aviso para revisar." },
];

const statuses = [
  { id: "draft", label: "Rascunho", confirm: null },
  { id: "open", label: "Aberto", confirm: "Todos os usuários vão ver o evento e receber um aviso no sininho. Abrir agora?" },
  { id: "locked", label: "Travado", confirm: "Ninguém mais muda a cédula e os palpites dos amigos ficam visíveis. Travar agora?" },
  { id: "finished", label: "Resultado", confirm: "Cada participante recebe a própria pontuação. Marque todos os vencedores antes. Publicar o resultado?" },
] as const;

/** ISO -> valor de <input type="datetime-local"> no fuso do navegador. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminOscar() {
  const [edition, setEdition] = useState<Edition | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { data: e, error } = await supabase.from("oscar_editions").select("*").eq("year", 2027).maybeSingle();
    if (error) { toast.error("Não foi possível carregar."); setLoading(false); return; }
    setEdition(e as Edition | null);
    if (e) {
      const { data } = await supabase.from("oscar_categories").select("id,name,sort_order,is_major,nominee_type").eq("edition_id", e.id).order("sort_order");
      setCats((data ?? []) as Category[]);
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const [locksAt, setLocksAt] = useState("");
  useEffect(() => { setLocksAt(toLocalInput(edition?.locks_at ?? null)); }, [edition?.locks_at]);

  const setStatus = async (status: (typeof statuses)[number]) => {
    if (!edition || edition.status === status.id) return;
    if (status.confirm && !window.confirm(status.confirm)) return;
    const { error } = await supabase.from("oscar_editions").update({ status: status.id }).eq("id", edition.id);
    if (error) return toast.error("Falha ao mudar a publicação.");
    setEdition({ ...edition, status: status.id });
    toast.success(`Evento: ${status.label}.`);
  };

  const saveLocksAt = async () => {
    if (!edition) return;
    const iso = locksAt ? new Date(locksAt).toISOString() : null;
    const { error } = await supabase.from("oscar_editions").update({ locks_at: iso }).eq("id", edition.id);
    if (error) return toast.error("Falha ao salvar a hora da trava.");
    setEdition({ ...edition, locks_at: iso });
    toast.success("Hora da trava salva.");
  };

  const setMode = async (mode: string) => {
    if (!edition) return;
    if (mode === "official" && edition.status === "open" && !window.confirm("Quem já tem cédula recebe um aviso para revisar. Mudar para Valendo?")) return;
    const { error } = await supabase.from("oscar_editions").update({ mode }).eq("id", edition.id);
    if (error) return toast.error("Falha ao trocar o modo.");
    setEdition({ ...edition, mode });
    toast.success("Modo atualizado.");
  };

  const saveCat = async (c: Category, patch: Partial<Category>) => {
    setCats((list) => list.map((x) => (x.id === c.id ? { ...x, ...patch } : x)));
    const { error } = await supabase.from("oscar_categories").update(patch).eq("id", c.id);
    if (error) { toast.error("Falha ao salvar."); load(); }
  };

  const move = async (i: number, dir: -1 | 1) => {
    const a = cats[i], b = cats[i + dir];
    if (!a || !b) return;
    const next = [...cats];
    next[i] = { ...b, sort_order: a.sort_order };
    next[i + dir] = { ...a, sort_order: b.sort_order };
    setCats(next);
    const r1 = await supabase.from("oscar_categories").update({ sort_order: b.sort_order }).eq("id", a.id);
    const r2 = await supabase.from("oscar_categories").update({ sort_order: a.sort_order }).eq("id", b.id);
    if (r1.error || r2.error) { toast.error("Falha ao reordenar."); load(); }
  };

  if (loading) return <p className="text-muted-foreground">Carregando…</p>;
  if (!edition) return <p className="text-muted-foreground">Edição 2027 não encontrada.</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 flex-wrap">
        <Trophy className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-heading font-bold">Meu Oscar 2027</h2>
        {edition.status === "draft"
          ? <Badge variant="secondary" className="gap-1"><Lock className="h-3 w-3" />Visível só para admins</Badge>
          : <Badge className="gap-1"><Globe className="h-3 w-3" />Visível para todos · {oscarPhaseLabel(edition)}</Badge>}
      </div>

      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <h3 className="font-semibold">Publicação</h3>
        <div className="flex gap-2 flex-wrap">
          {statuses.map((st) => (
            <Button key={st.id} variant={edition.status === st.id ? "default" : "outline"} onClick={() => setStatus(st)}>{st.label}</Button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Rascunho: só admins. Aberto: todos montam a cédula (aviso para todos). Travado: ninguém muda e os palpites dos amigos aparecem.
          Resultado: cada participante recebe a pontuação.
        </p>
        {edition.status === "open" && oscarPhase(edition) === "locked" && (
          <p className="text-sm font-medium">A hora da trava já passou: as cédulas já estão travadas.</p>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-sm">
            <span className="block text-muted-foreground">Cédulas travam em (seu fuso)</span>
            <Input type="datetime-local" value={locksAt} onChange={(e) => setLocksAt(e.target.value)} className="w-auto" />
          </label>
          <Button variant="outline" onClick={saveLocksAt} disabled={locksAt === toLocalInput(edition.locks_at)}>Salvar trava</Button>
        </div>
        <p className="text-sm text-muted-foreground">Cerimônia: {edition.ceremony_date ? new Date(edition.ceremony_date + "T12:00:00").toLocaleDateString("pt-BR") : "Sem data"}</p>
      </section>

      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <h3 className="font-semibold">Fase da cédula</h3>
        <div className="flex gap-2 flex-wrap">
          {modes.map((m) => (
            <Button key={m.id} variant={edition.mode === m.id ? "default" : "outline"} onClick={() => setMode(m.id)}>{m.label}</Button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{modes.find((m) => m.id === edition.mode)?.hint ?? "Modo antigo: escolha Esquenta ou Valendo."}</p>
      </section>

      <section className="rounded-lg border border-border bg-card p-4 space-y-2">
        <h3 className="font-semibold">Indicados e vencedores</h3>
        <p className="text-sm text-muted-foreground">No Esquenta, estes são os "principais cotados". No Valendo, a cédula mostra só eles. Marque os vencedores durante a cerimônia: o bolão pontua na hora.</p>
        {cats.map((c) => <AdminOscarNominees key={c.id} category={c} />)}
      </section>

      <section className="rounded-lg border border-border bg-card p-4 space-y-2">
        <h3 className="font-semibold">Categorias ({cats.length})</h3>
        {cats.map((c, i) => (
          <div key={c.id} className="flex items-center gap-2">
            <span className="w-6 text-sm text-muted-foreground">{i + 1}</span>
            <Input defaultValue={c.name} maxLength={120} onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && saveCat(c, { name: e.target.value.trim() })} />
            <label className="flex items-center gap-1 text-xs whitespace-nowrap">
              <Switch checked={c.is_major} onCheckedChange={(v) => saveCat(c, { is_major: v })} /> Destaque
            </label>
            <Button size="icon" variant="ghost" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" aria-label="Descer" disabled={i === cats.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
          </div>
        ))}
      </section>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Loader2, Plus, Trash2, Trophy, User } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { getTMDBImageUrl, getTMDBProfileUrl, searchMovies, searchPerson } from "@/lib/tmdb";

type Category = { id: string; name: string; nominee_type: string };
type Nominee = { id: string; tmdb_id: number | null; title: string | null; person_name: string | null; image_url: string | null; is_winner: boolean };
type Result = { tmdb_id: number; name: string; image: string | null; year?: string };

/**
 * Indicados de uma categoria do Meu Oscar: adicionar pelo TMDB, remover e
 * marcar vencedores. Nas categorias de pessoa, tmdb_id é o da pessoa e title
 * é o filme; nas de filme, tmdb_id é o do filme e person_name é o crédito.
 */
export function AdminOscarNominees({ category }: { category: Category }) {
  const isPerson = category.nominee_type === "person";
  const [open, setOpen] = useState(false);
  const [nominees, setNominees] = useState<Nominee[] | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [searching, setSearching] = useState(false);
  const [extra, setExtra] = useState("");
  const timer = useRef<number>();

  const load = async () => {
    const { data, error } = await supabase
      .from("oscar_nominees")
      .select("id,tmdb_id,title,person_name,image_url,is_winner")
      .eq("category_id", category.id)
      .order("created_at");
    if (error) { toast.error("Não foi possível carregar os indicados."); return; }
    setNominees((data ?? []) as Nominee[]);
  };

  useEffect(() => { if (open && nominees === null) void load(); });

  useEffect(() => {
    window.clearTimeout(timer.current);
    if (query.trim().length < 2) { setResults([]); return; }
    timer.current = window.setTimeout(async () => {
      setSearching(true);
      try {
        if (isPerson) {
          const r = await searchPerson(query);
          setResults(r.slice(0, 8).map((p) => ({ tmdb_id: p.id, name: p.name, image: p.profile_path ? getTMDBProfileUrl(p.profile_path) : null })));
        } else {
          const r = await searchMovies(query);
          setResults(r.slice(0, 8).map((m) => ({ tmdb_id: m.id, name: m.title, image: m.poster_path ? getTMDBImageUrl(m.poster_path, "w300") : null, year: m.release_date?.slice(0, 4) })));
        }
      } catch {
        toast.error("A busca no TMDB falhou.");
      }
      setSearching(false);
    }, 350);
    return () => window.clearTimeout(timer.current);
  }, [query, isPerson]);

  const add = async (r: Result) => {
    const row = isPerson
      ? { category_id: category.id, tmdb_id: r.tmdb_id, person_name: r.name, title: extra.trim() || null, image_url: r.image }
      : { category_id: category.id, tmdb_id: r.tmdb_id, title: r.name, person_name: extra.trim() || null, image_url: r.image };
    const { error } = await supabase.from("oscar_nominees").insert(row);
    if (error) { toast.error("Não foi possível adicionar."); return; }
    setQuery(""); setExtra(""); setResults([]);
    toast.success(`${r.name} adicionado`);
    void load();
  };

  const remove = async (n: Nominee) => {
    if (!window.confirm(`Remover ${n.person_name || n.title} desta categoria? Palpites que apontavam para este indicado deixam de valer ponto por ele.`)) return;
    const { error } = await supabase.from("oscar_nominees").delete().eq("id", n.id);
    if (error) { toast.error("Não foi possível remover."); return; }
    void load();
  };

  const setWinner = async (n: Nominee, value: boolean) => {
    setNominees((list) => list?.map((x) => (x.id === n.id ? { ...x, is_winner: value } : x)) ?? null);
    const { error } = await supabase.from("oscar_nominees").update({ is_winner: value }).eq("id", n.id);
    if (error) { toast.error("Não foi possível salvar o vencedor."); void load(); }
  };

  const winners = nominees?.filter((n) => n.is_winner).length ?? 0;

  return (
    <div className="rounded-md border border-border">
      <button type="button" className="flex w-full items-center gap-2 p-3 text-left text-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="flex-1 font-medium">{category.name}</span>
        {nominees && <span className="text-xs text-muted-foreground">{nominees.length} indicados{winners > 0 ? ` · ${winners} vencedor${winners > 1 ? "es" : ""}` : ""}</span>}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-border p-3">
          {nominees === null ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : nominees.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum indicado ainda.</p>
          ) : (
            <ul className="space-y-2">
              {nominees.map((n) => (
                <li key={n.id} className="flex items-center gap-2">
                  {n.image_url ? <img src={n.image_url} alt="" className="h-12 w-8 rounded object-cover" /> : <span className="flex h-12 w-8 items-center justify-center rounded bg-muted"><User className="h-3 w-3" /></span>}
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="truncate font-medium">{isPerson ? n.person_name : n.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{isPerson ? n.title : n.person_name}</p>
                  </div>
                  <label className="flex items-center gap-1 text-xs">
                    <Switch checked={n.is_winner} onCheckedChange={(v) => setWinner(n, v)} aria-label={`Vencedor: ${isPerson ? n.person_name : n.title}`} />
                    <Trophy className={`h-3.5 w-3.5 ${n.is_winner ? "text-primary" : "text-muted-foreground"}`} />
                  </label>
                  <Button size="icon" variant="ghost" aria-label="Remover indicado" onClick={() => remove(n)}><Trash2 className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2 rounded-md bg-muted/40 p-2">
            <p className="flex items-center gap-1 text-xs font-medium"><Plus className="h-3 w-3" />Adicionar indicado</p>
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={isPerson ? "Buscar pessoa no TMDB" : "Buscar filme no TMDB"} />
            <Input value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={200} placeholder={isPerson ? "Filme (opcional)" : "Crédito ou país (opcional)"} />
            {searching && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            {results.length > 0 && (
              <ul className="space-y-1">
                {results.map((r) => (
                  <li key={r.tmdb_id}>
                    <button type="button" onClick={() => add(r)} className="flex w-full items-center gap-2 rounded p-1 text-left text-sm hover:bg-accent/10">
                      {r.image ? <img src={r.image} alt="" className="h-10 w-7 rounded object-cover" /> : <span className="h-10 w-7 rounded bg-muted" />}
                      <span className="truncate">{r.name}{r.year ? ` (${r.year})` : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

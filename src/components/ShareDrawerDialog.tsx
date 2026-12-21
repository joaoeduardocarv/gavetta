import { useState } from "react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Users, Send, Loader2, Check, Lock, Unlock, Link2, Copy } from "lucide-react";
import { useFriendships, FriendProfile } from "@/hooks/useFriendships";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useToast } from "@/hooks/use-toast";
import { DrawerVisibilityPicker } from "@/components/DrawerVisibilityPicker";
import { MAX_DRAWER_MEMBERS, drawerRuleMessage, drawerShareUrl, type DrawerVisibility } from "@/lib/drawerVisibility";

interface ShareDrawerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drawerId: string;
  drawerName: string;
  currentPermission?: string;
  currentVisibility: DrawerVisibility;
  publicSlug?: string;
  /** Chamado depois de mudar quem vê ou quem edita, para atualizar a lista. */
  onChanged?: () => void;
}

const LINK_HINT: Record<DrawerVisibility, string> = {
  private: "Só você e os convidados conseguem abrir este link.",
  friends: "Seus amigos e os convidados conseguem abrir este link.",
  public: "Qualquer pessoa com o link vê esta gavetta, mesmo sem conta.",
};

export function ShareDrawerDialog({
  open,
  onOpenChange,
  drawerId,
  drawerName,
  currentPermission = "open",
  currentVisibility,
  publicSlug,
  onChanged,
}: ShareDrawerDialogProps) {
  const { user } = useAuth();
  const { friends, friendsLoading } = useFriendships();
  const { isPremium } = useIsPremium();
  const { toast } = useToast();
  const [sending, setSending] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string[]>([]);
  const [isLocked, setIsLocked] = useState(currentPermission === "locked");
  const [updatingPermission, setUpdatingPermission] = useState(false);
  const [visibility, setVisibility] = useState<DrawerVisibility>(currentVisibility);
  const [updatingVisibility, setUpdatingVisibility] = useState(false);
  const shareUrl = publicSlug ? drawerShareUrl(publicSlug) : null;

  const handleVisibilityChange = async (next: DrawerVisibility) => {
    if (next === visibility) return;
    const previous = visibility;
    setVisibility(next);
    setUpdatingVisibility(true);
    try {
      const { error } = await supabase.from("user_custom_drawers").update({ visibility: next }).eq("id", drawerId);
      if (error) throw error;
      onChanged?.();
      toast({
        title: next === "public" ? "Gavetta pública" : next === "friends" ? "Visível para amigos" : "Só para você",
        description: LINK_HINT[next],
      });
    } catch (error) {
      setVisibility(previous);
      toast({ title: "Não foi possível mudar", description: drawerRuleMessage(error), variant: "destructive" });
    } finally {
      setUpdatingVisibility(false);
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast({ title: "Link copiado", description: LINK_HINT[visibility] });
    } catch {
      toast({ title: "Não foi possível copiar", description: "Selecione o link e copie manualmente.", variant: "destructive" });
    }
  };

  const handlePermissionToggle = async (locked: boolean) => {
    setUpdatingPermission(true);
    try {
      const newPermission = locked ? "locked" : "open";
      const { error } = await supabase
        .from("user_custom_drawers")
        .update({ shared_permission: newPermission })
        .eq("id", drawerId);

      if (error) throw error;

      setIsLocked(locked);
      onChanged?.();
      toast({
        title: locked ? "Gaveta trancada 🔒" : "Gaveta aberta 🔓",
        description: locked
          ? "Apenas você pode adicionar ou remover conteúdo."
          : "Todos os membros podem adicionar e remover conteúdo.",
      });
    } catch (error) {
      toast({ title: "Erro", description: drawerRuleMessage(error), variant: "destructive" });
    } finally {
      setUpdatingPermission(false);
    }
  };

  const handleShare = async (friend: FriendProfile) => {
    if (!user) return;
    setSending(friend.id);

    try {
      const { error: memberError } = await supabase
        .from("shared_drawer_members")
        .insert({
          drawer_id: drawerId,
          user_id: friend.id,
          invited_by: user.id,
          status: "pending",
        });

      if (memberError) {
        if (memberError.code === "23505") {
          toast({ title: "Já compartilhado", description: `Essa gaveta já foi compartilhada com ${friend.username}.`, variant: "destructive" });
          return;
        }
        throw memberError;
      }

      setSentTo(prev => [...prev, friend.id]);
      toast({ title: "Convite enviado!", description: `${friend.username} receberá o convite.` });
    } catch (error) {
      toast({ title: "Convite não enviado", description: drawerRuleMessage(error), variant: "destructive" });
    } finally {
      setSending(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setSentTo([]); }}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl flex items-center gap-2">
            <Users className="h-5 w-5" />
            Compartilhar "{drawerName}"
          </DialogTitle>
          <DialogDescription>
            Defina quem vê esta gavetta, copie o link e convide amigos para editar.
          </DialogDescription>
        </DialogHeader>

        <DrawerVisibilityPicker
          idPrefix={`share-visibility-${drawerId}`}
          value={visibility}
          onChange={handleVisibilityChange}
          canPublish={isPremium}
          disabled={updatingVisibility}
        />

        {shareUrl && (
          <div className="space-y-2">
            <Label htmlFor={`share-link-${drawerId}`} className="text-sm font-semibold flex items-center gap-2">
              <Link2 className="h-4 w-4" aria-hidden="true" /> Link da gavetta
            </Label>
            <div className="flex gap-2">
              <Input id={`share-link-${drawerId}`} readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} className="text-xs" />
              <Button type="button" variant="outline" onClick={handleCopyLink} aria-label="Copiar link da gavetta">
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{LINK_HINT[visibility]}</p>
          </div>
        )}

        <Separator />

        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Convidar para editar</h3>
          <p className="text-xs text-muted-foreground">
            Até {MAX_DRAWER_MEMBERS} amigos podem participar, mesmo sem Gavetta+.
          </p>
        </div>

        {/* Permission Toggle */}
        <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/30">
          <div className="flex items-center gap-3">
            {isLocked ? (
              <Lock className="h-5 w-5 text-amber-500" />
            ) : (
              <Unlock className="h-5 w-5 text-green-500" />
            )}
            <div>
              <Label htmlFor={`share-lock-${drawerId}`} className="text-sm font-medium">
                {isLocked ? "Somente dono edita" : "Todos podem editar"}
              </Label>
              <p className="text-xs text-muted-foreground">
                {isLocked
                  ? "Apenas você pode adicionar ou remover conteúdo."
                  : "Membros podem adicionar e remover conteúdo."}
              </p>
            </div>
          </div>
          <Switch
            id={`share-lock-${drawerId}`}
            checked={isLocked}
            onCheckedChange={handlePermissionToggle}
            disabled={updatingPermission}
          />
        </div>

        {!isPremium ? (
          <p className="rounded-lg border border-accent/30 bg-accent/5 p-3 text-sm text-muted-foreground">
            Os convites que você já fez continuam valendo. Para convidar novos amigos, conheça o{" "}
            <Link to="/gavetta-plus" className="font-medium text-accent underline-offset-2 hover:underline">Gavetta+</Link>.
          </p>
        ) : friendsLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : friends.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-muted-foreground text-sm">Você ainda não tem amigos adicionados.</p>
          </div>
        ) : (
          <ScrollArea className="max-h-[260px]">
            <div className="space-y-2">
              {friends.map((friend) => {
                const alreadySent = sentTo.includes(friend.id);
                return (
                  <div
                    key={friend.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-border hover:bg-accent/5 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarImage src={friend.avatar_url || undefined} />
                        <AvatarFallback>{friend.username?.[0]?.toUpperCase() || "?"}</AvatarFallback>
                      </Avatar>
                      <span className="font-medium text-sm">{friend.username}</span>
                    </div>
                    <Button
                      size="sm"
                      variant={alreadySent ? "secondary" : "default"}
                      disabled={sending === friend.id || alreadySent}
                      onClick={() => handleShare(friend)}
                    >
                      {sending === friend.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : alreadySent ? (
                        <><Check className="h-4 w-4 mr-1" /> Enviado</>
                      ) : (
                        <><Send className="h-4 w-4 mr-1" /> Enviar</>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}

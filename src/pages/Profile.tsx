import { useState, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { User, Mail, Calendar, Globe, Lock, Bell, Camera, LogOut, ChevronRight, Shield, Share2, Eye, EyeOff, Sparkles, BarChart3, Ban } from "lucide-react";
import { AvatarPickerDialog, getAvatarById } from "@/components/AvatarPickerDialog";
import { EditProfileDialog, type EditableProfile } from "@/components/EditProfileDialog";
import { publicProfilePath } from "@/lib/handle";
import { ChangePasswordDialog } from "@/components/ChangePasswordDialog";
import { ProfileStats } from "@/components/ProfileStats";
import { NotificationSettingsDialog } from "@/components/NotificationSettingsDialog";
import { BlockedUsersDialog } from "@/components/BlockedUsersDialog";
import { DeleteAccountDialog } from "@/components/DeleteAccountDialog";
import { PremiumBadge } from "@/components/premium/PremiumBadge";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useGavettaPlusEnabled } from "@/lib/gavettaPlus";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

export default function Profile() {
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isNotifSettingsOpen, setIsNotifSettingsOpen] = useState(false);
  const [isBlockedOpen, setIsBlockedOpen] = useState(false);
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState<string>("joker");
  const [isLoading, setIsLoading] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [isPublicProfile, setIsPublicProfile] = useState(false);
  const [identity, setIdentity] = useState<EditableProfile>({ username: null, handle: null });
  const { user, signOut } = useAuth();
  const { isAdmin } = useIsAdmin();
  const { enabled: gavettaPlusEnabled } = useGavettaPlusEnabled();
  const { isPremium, subscription } = useIsPremium();
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    if (window.location.hash === "#estatisticas") {
      document.getElementById("estatisticas")?.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  useEffect(() => {
    async function loadProfile() {
      if (!user?.id) return;
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('avatar_url, is_public, username, handle')
          .eq('id', user.id)
          .single();
        if (error) console.error('Error loading profile:', error);
        else {
          if (data?.avatar_url) setSelectedAvatar(data.avatar_url);
          setIsPublicProfile(data?.is_public ?? false);
          setIdentity({ username: data?.username ?? null, handle: data?.handle ?? null });
        }
      } catch (err) {
        console.error('Error loading profile:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadProfile();
  }, [user?.id]);

  const handleAvatarSelect = async (avatarId: string) => {
    setSelectedAvatar(avatarId);
    if (!user?.id) return;
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: avatarId })
        .eq('id', user.id);
      if (error) {
        toast({ title: "Erro", description: "Não foi possível salvar o avatar.", variant: "destructive" });
      } else {
        toast({ title: "Avatar atualizado!", description: "Seu novo avatar foi salvo." });
      }
    } catch (err) {
      console.error('Error saving avatar:', err);
    }
  };

  const avatarData = getAvatarById(selectedAvatar);

  const handleSignOut = async () => {
    await signOut();
    toast({ title: "Até logo!", description: "Você saiu da sua conta." });
  };

  const identityProviders = new Set((user?.identities ?? []).map((identity) => identity.provider));
  const appProviders = Array.isArray(user?.app_metadata?.providers)
    ? user.app_metadata.providers.filter((provider): provider is string => typeof provider === "string")
    : [];
  appProviders.forEach((provider) => identityProviders.add(provider));
  if (typeof user?.app_metadata?.provider === "string") identityProviders.add(user.app_metadata.provider);
  const hasGoogle = identityProviders.has("google");
  const hasPassword = identityProviders.has("email");
  const loginMethods = hasGoogle && hasPassword ? "Google e senha" : hasGoogle ? "Google" : "Email e senha";

  return (
    <div className="min-h-screen bg-background pb-20">
      <Helmet>
        <title>Meu Perfil · Gavetta</title>
        <meta name="description" content="Suas estatísticas, avatar e configurações do Gavetta." />
        <link rel="canonical" href="https://gavetta.com.br/profile" />
        <meta name="robots" content="noindex" />
      </Helmet>
      <Header />
      
      <main className="container mx-auto px-4 py-6 max-w-lg">
        <h1 className="font-heading text-3xl font-bold text-foreground mb-6">
          Meu Perfil
        </h1>

        <div className="space-y-6">
          {/* Perfil do Usuário */}
          <div className="bg-card rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-4">
              <button onClick={() => setIsAvatarPickerOpen(true)} className="relative group">
                <Avatar className="h-20 w-20 cursor-pointer transition-all duration-200 group-hover:ring-2 group-hover:ring-primary/50">
                  {avatarData ? (
                    <AvatarImage src={avatarData.src} alt={avatarData.name} className="object-cover" />
                  ) : (
                    <AvatarFallback>{user?.email?.charAt(0).toUpperCase() || "U"}</AvatarFallback>
                  )}
                </Avatar>
                <div className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera className="h-6 w-6 text-white" />
                </div>
              </button>
              <div className="min-w-0 flex-1">
                <h3 className="font-heading text-xl font-bold text-foreground flex flex-wrap items-center gap-2 break-words">
                  {identity.username || user?.user_metadata?.username || user?.user_metadata?.full_name || "Usuário"}
                  {isPremium && <PremiumBadge />}
                </h3>
                {identity.handle ? (
                  <p className="text-sm font-medium text-foreground/80 break-all">@{identity.handle}</p>
                ) : !isLoading && (
                  <button type="button" onClick={() => setIsEditProfileOpen(true)} className="text-sm font-medium text-primary underline-offset-2 hover:underline">
                    Escolha seu @
                  </button>
                )}
                <p className="text-sm text-muted-foreground break-all">{user?.email}</p>
              </div>
            </div>
            <Button variant="outline" className="w-full" onClick={() => setIsEditProfileOpen(true)}>
              <User className="h-4 w-4 mr-2" />
              Editar Perfil
            </Button>
          </div>

          <Separator />

          {/* Estatísticas */}
          <div id="estatisticas" className="space-y-3">
            <ProfileStats />
            <Button
              variant="outline"
              className="w-full justify-between"
              onClick={() => navigate("/stats")}
            >
              <span className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                Minhas estatísticas
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Button>
          </div>

          <Separator />

          {/* Informações */}
          <div className="bg-card rounded-lg p-6 space-y-4">
            <h3 className="font-heading font-bold text-foreground mb-4">Informações</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-sm">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">{user?.email}</span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">
                  Membro desde {user?.created_at ? new Date(user.created_at).toLocaleDateString('pt-BR') : '-'}
                </span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Shield className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">
                  Login via {loginMethods}
                </span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Globe className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Brasil</span>
              </div>
            </div>
          </div>

          <Separator />

          {/* Tema */}
          <div className="bg-card rounded-lg p-6">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-base font-medium">Tema</Label>
                <p className="text-sm text-muted-foreground">{gavettaPlusEnabled && isPremium ? "Sua paleta de cinema" : "Claro e escuro"}</p>
              </div>
              <ThemeToggle />
            </div>
          </div>

          <Separator />

          {/* Configurações */}
          <div className="bg-card rounded-lg p-6 space-y-1">
            <h3 className="font-heading font-bold text-foreground mb-4">Configurações</h3>

            {gavettaPlusEnabled && (
              <button
                onClick={() => navigate(subscription ? "/conta/assinatura" : "/gavetta-plus")}
                className="w-full flex items-center justify-between py-3 px-1 rounded-md hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Sparkles className="h-4 w-4 text-accent" />
                  <div className="text-left">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-foreground">Gavetta+</p>
                      {isPremium && <PremiumBadge showIcon={false} />}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {subscription ? "Gerenciar sua assinatura" : isPremium ? "Conhecer seus benefícios" : "Mais descobertas. Mais do seu cinema."}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>
            )}

            <button
              onClick={() => setIsChangePasswordOpen(true)}
              className="w-full flex items-center justify-between py-3 px-1 rounded-md hover:bg-muted/50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Lock className="h-4 w-4 text-muted-foreground" />
                <div className="text-left">
                  <p className="text-sm font-medium text-foreground">{hasPassword ? "Alterar senha" : "Criar senha"}</p>
                  <p className="text-xs text-muted-foreground">
                    {hasPassword ? "Atualize sua senha de acesso" : "Use Google ou senha na mesma conta"}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>

            {/* Notificações */}
            <button
              onClick={() => setIsNotifSettingsOpen(true)}
              className="w-full flex items-center justify-between py-3 px-1 rounded-md hover:bg-muted/50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-muted-foreground" />
                <div className="text-left">
                  <p className="text-sm font-medium text-foreground">Notificações de conteúdo</p>
                  <p className="text-xs text-muted-foreground">Streaming, temporadas e episódios</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>

            {/* Pessoas bloqueadas */}
            <button
              onClick={() => setIsBlockedOpen(true)}
              className="w-full flex items-center justify-between py-3 px-1 rounded-md hover:bg-muted/50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Ban className="h-4 w-4 text-muted-foreground" />
                <div className="text-left">
                  <p className="text-sm font-medium text-foreground">Pessoas bloqueadas</p>
                  <p className="text-xs text-muted-foreground">Veja e desbloqueie quem você bloqueou</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>

            {/* Perfil Público */}
            <div className="flex items-center justify-between py-3 px-1">
              <div className="flex items-center gap-3">
                {isPublicProfile ? <Eye className="h-4 w-4 text-muted-foreground" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
                <div>
                  <p className="text-sm font-medium text-foreground">Perfil Público</p>
                  <p className="text-xs text-muted-foreground">
                    {isPublicProfile ? "Qualquer pessoa pode ver seu perfil" : "Só seus amigos veem seu perfil"}
                  </p>
                </div>
              </div>
              <Switch
                checked={isPublicProfile}
                onCheckedChange={async (checked) => {
                  setIsPublicProfile(checked);
                  if (!user?.id) return;
                  const { error } = await supabase
                    .from('profiles')
                    .update({ is_public: checked })
                    .eq('id', user.id);
                  if (error) {
                    setIsPublicProfile(!checked);
                    toast({ title: "Erro", description: "Não foi possível alterar a visibilidade.", variant: "destructive" });
                  } else {
                    toast({ title: checked ? "Perfil público!" : "Perfil privado", description: checked ? "Seu perfil agora pode ser visto por qualquer pessoa." : "Agora só seus amigos veem seu perfil." });
                  }
                }}
              />
            </div>

            {/* Link do perfil público */}
            {isPublicProfile && identity.handle && (
              <button
                onClick={async () => {
                  const url = `${window.location.origin}${publicProfilePath(identity.handle!)}`;
                  if (navigator.share) {
                    try { await navigator.share({ title: "Meu perfil Gavetta", url }); } catch { /* compartilhamento cancelado */ }
                  } else {
                    await navigator.clipboard.writeText(url);
                    toast({ title: "Link copiado!", description: url });
                  }
                }}
                className="w-full flex items-center justify-between py-3 px-1 rounded-md hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Share2 className="h-4 w-4 text-muted-foreground" />
                  <div className="text-left">
                    <p className="text-sm font-medium text-foreground">Compartilhar Perfil</p>
                    <p className="text-xs text-muted-foreground">Copie o link do seu perfil público</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>
            )}
          </div>

          <Separator />

          {isAdmin && (
            <div className="bg-card rounded-lg p-6">
              <Button variant="outline" className="w-full" onClick={() => navigate("/admin")}>
                Painel de administração
              </Button>
            </div>
          )}



          {/* Sair */}
          <div className="bg-card rounded-lg p-6">
            <Button variant="destructive" className="w-full" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" />
              Sair da Conta
            </Button>
            {!isAdmin && (
              <Button
                variant="link"
                className="mt-2 w-full text-xs text-muted-foreground hover:text-destructive"
                onClick={() => setIsDeleteAccountOpen(true)}
              >
                Excluir minha conta
              </Button>
            )}
          </div>

          {/* Sobre */}
          <div className="bg-card rounded-lg p-6 space-y-2">
            <h3 className="font-heading font-bold text-foreground">Sobre</h3>
            <p className="text-sm text-muted-foreground">Gavetta • Versão 1.0.0</p>
            <p className="text-xs text-muted-foreground">Organize suas séries e filmes favoritos.</p>
          </div>
        </div>
      </main>

      <BottomNav />

      <AvatarPickerDialog
        open={isAvatarPickerOpen}
        onOpenChange={setIsAvatarPickerOpen}
        currentAvatar={selectedAvatar}
        onSelectAvatar={handleAvatarSelect}
      />
      <EditProfileDialog open={isEditProfileOpen} onOpenChange={setIsEditProfileOpen} profile={identity} onSaved={setIdentity} />
      <ChangePasswordDialog
        open={isChangePasswordOpen}
        onOpenChange={setIsChangePasswordOpen}
        email={user?.email ?? ""}
        hasPassword={hasPassword}
      />
      <NotificationSettingsDialog open={isNotifSettingsOpen} onOpenChange={setIsNotifSettingsOpen} />
      <BlockedUsersDialog open={isBlockedOpen} onOpenChange={setIsBlockedOpen} />
      <DeleteAccountDialog
        open={isDeleteAccountOpen}
        onOpenChange={setIsDeleteAccountOpen}
        onDeleted={async () => {
          // A sessão já não vale mais no servidor; limpa o estado local.
          await signOut().catch(() => undefined);
          navigate("/welcome");
        }}
      />
    </div>
  );
}

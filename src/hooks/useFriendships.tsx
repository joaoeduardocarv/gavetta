import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { errorMessage, errorCode } from "@/lib/utils";

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
  updated_at: string;
}

export interface FriendProfile {
  id: string;
  username: string | null;
  avatar_url: string | null;
  handle?: string | null;
  friendship_id: string;
  is_requester: boolean;
}

export function useFriendships() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch accepted friends
  const { data: friends = [], isLoading: friendsLoading } = useQuery({
    queryKey: ["friends", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      const { data: friendships, error } = await supabase
        .from("friendships")
        .select("*")
        .eq("status", "accepted")
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

      if (error) throw error;

      // Get friend profiles
      const friendIds = friendships.map((f) =>
        f.requester_id === user.id ? f.addressee_id : f.requester_id
      );

      if (friendIds.length === 0) return [];

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("*")
        .in("id", friendIds);

      if (profilesError) throw profilesError;

      return friendships.map((f) => {
        const friendId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
        const profile = profiles.find((p) => p.id === friendId);
        return {
          id: friendId,
          username: profile?.username,
          avatar_url: profile?.avatar_url,
          handle: profile?.handle ?? null,
          friendship_id: f.id,
          is_requester: f.requester_id === user.id,
        } as FriendProfile;
      });
    },
    enabled: !!user?.id,
  });

  // Fetch pending requests received
  const { data: pendingRequests = [], isLoading: pendingLoading } = useQuery({
    queryKey: ["pending-requests", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      const { data: friendships, error } = await supabase
        .from("friendships")
        .select("*")
        .eq("addressee_id", user.id)
        .eq("status", "pending");

      if (error) throw error;

      const requesterIds = friendships.map((f) => f.requester_id);
      if (requesterIds.length === 0) return [];

      const { data: profiles, error: profilesError } = await supabase.rpc(
        "get_pending_friend_profiles"
      );

      if (profilesError) throw profilesError;

      return friendships.map((f) => {
        const profile = profiles.find((p) => p.id === f.requester_id);
        return {
          id: f.requester_id,
          username: profile?.username,
          avatar_url: profile?.avatar_url,
          friendship_id: f.id,
          is_requester: false,
        } as FriendProfile;
      });
    },
    enabled: !!user?.id,
  });

  // Fetch pending requests SENT by current user (waiting for response)
  const { data: sentRequests = [], isLoading: sentLoading } = useQuery({
    queryKey: ["sent-requests", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      const { data: friendships, error } = await supabase
        .from("friendships")
        .select("*")
        .eq("requester_id", user.id)
        .eq("status", "pending");

      if (error) throw error;

      const addresseeIds = friendships.map((f) => f.addressee_id);
      if (addresseeIds.length === 0) return [];

      const { data: profiles, error: profilesError } = await supabase.rpc(
        "get_pending_friend_profiles"
      );

      if (profilesError) throw profilesError;

      return friendships.map((f) => {
        const profile = profiles.find((p) => p.id === f.addressee_id);
        return {
          id: f.addressee_id,
          username: profile?.username,
          avatar_url: profile?.avatar_url,
          friendship_id: f.id,
          is_requester: true,
        } as FriendProfile;
      });
    },
    enabled: !!user?.id,
  });

  // Send friend request
  const sendRequest = useMutation({
    mutationFn: async (addresseeId: string) => {
      if (!user?.id) throw new Error("Não autenticado");

      // Se a outra pessoa já me pediu, aceitar o pedido dela em vez de criar um
      // pedido no sentido contrário (que viraria uma amizade duplicada).
      const { data: incoming, error: incomingError } = await supabase
        .from("friendships")
        .select("id")
        .eq("requester_id", addresseeId)
        .eq("addressee_id", user.id)
        .eq("status", "pending")
        .maybeSingle();
      if (incomingError) throw incomingError;
      if (incoming) {
        const { error } = await supabase.from("friendships").update({ status: "accepted" }).eq("id", incoming.id);
        if (error) throw error;
        return "accepted" as const;
      }

      // Create friendship
      const { error: friendshipError } = await supabase
        .from("friendships")
        .insert({
          requester_id: user.id,
          addressee_id: addresseeId,
          status: "pending",
        });

      if (friendshipError) throw friendshipError;
      return "sent" as const;
    },
    onSuccess: (result) => {
      if (result === "accepted") toast({ title: "Vocês agora são amigos!", description: "Essa pessoa já tinha te enviado um pedido." });
      else toast({ title: "Pedido enviado!", description: "Aguardando aceitação." });
      queryClient.invalidateQueries({ queryKey: ["friends"] });
      queryClient.invalidateQueries({ queryKey: ["sent-requests"] });
      queryClient.invalidateQueries({ queryKey: ["pending-requests"] });
      queryClient.invalidateQueries({ queryKey: ["notification-pending"] });
    },
    onError: (error) => {
      if (errorCode(error) === "23505") {
        toast({
          title: "Já existe um pedido",
          description: "Você já enviou um pedido para esta pessoa.",
          variant: "destructive",
        });
      } else {
        toast({ title: "Erro", description: errorMessage(error), variant: "destructive" });
      }
    },
  });

  // Accept friend request
  const acceptRequest = useMutation({
    mutationFn: async (friendshipId: string) => {
      if (!user?.id) throw new Error("Não autenticado");

      const { data: friendship, error } = await supabase
        .from("friendships")
        .update({ status: "accepted" })
        .eq("id", friendshipId)
        .select()
        .maybeSingle();

      if (error) throw error;
      if (!friendship) throw new Error("Este pedido foi cancelado por quem enviou.");


    },
    onSuccess: () => {
      toast({ title: "Amizade aceita!" });
      queryClient.invalidateQueries({ queryKey: ["friends"] });
      queryClient.invalidateQueries({ queryKey: ["pending-requests"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["notification-pending"] });
    },
    onError: (error) => {
      toast({ title: "Erro", description: errorMessage(error), variant: "destructive" });
    },
  });

  // Reject friend request
  const rejectRequest = useMutation({
    mutationFn: async (friendshipId: string) => {
      const { error } = await supabase
        .from("friendships")
        .delete()
        .eq("id", friendshipId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Pedido recusado" });
      queryClient.invalidateQueries({ queryKey: ["pending-requests"] });
      queryClient.invalidateQueries({ queryKey: ["notification-pending"] });
    },
    onError: (error) => {
      toast({ title: "Erro", description: errorMessage(error), variant: "destructive" });
    },
  });

  // Remove friend
  const removeFriend = useMutation({
    mutationFn: async (friendshipId: string) => {
      const { error } = await supabase
        .from("friendships")
        .delete()
        .eq("id", friendshipId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Amizade desfeita" });
      queryClient.invalidateQueries({ queryKey: ["friends"] });
      queryClient.invalidateQueries({ queryKey: ["friend-activities"] });
    },
    onError: (error) => {
      toast({ title: "Erro", description: errorMessage(error), variant: "destructive" });
    },
  });

  // Cancel a sent friend request
  const cancelSentRequest = useMutation({
    mutationFn: async (friendshipId: string) => {
      const { error } = await supabase
        .from("friendships")
        .delete()
        .eq("id", friendshipId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Pedido cancelado" });
      queryClient.invalidateQueries({ queryKey: ["sent-requests"] });
    },
    onError: (error) => {
      toast({ title: "Erro", description: errorMessage(error), variant: "destructive" });
    },
  });

  return {
    friends,
    friendsLoading,
    pendingRequests,
    pendingLoading,
    sentRequests,
    sentLoading,
    sendRequest,
    acceptRequest,
    rejectRequest,
    removeFriend,
    cancelSentRequest,
  };
}

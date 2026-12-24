import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from "react";
import { DEFAULT_DRAWER_VISIBILITY, toDrawerVisibility, type DrawerVisibility } from "@/lib/drawerVisibility";
import { Content } from "@/lib/mockData";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { trackEvent } from "@/hooks/useAnalytics";
import { funnelEvents } from "@/lib/funnel";
import {
  getMovieDetails,
  getMovieCredits,
  getMovieWatchProviders,
  getTVDetails,
  getTVCredits,
  getTVWatchProviders,
  extractStreamingNames,
  extractStreamingLogos
} from "@/lib/tmdb";
import { extractTmdbInfoFromId, normalizeStoredContent } from "@/lib/contentNormalizer";
import { getEffectiveSeriesRating, makeKey } from "@/lib/ratingInheritance";

// IDs das gavetas padrão mutuamente exclusivas
export const DEFAULT_DRAWER_IDS = ['to-watch', 'watching', 'watched'] as const;
export type DefaultDrawerId = typeof DEFAULT_DRAWER_IDS[number];

export interface CustomDrawer {
  id: string;
  name: string;
  icon: string;
  color: string;
  shared_permission?: string;
  visibility?: DrawerVisibility;
  /** Identificador do link da gaveta (/g/<slug>). */
  public_slug?: string;
}

export interface ContentDrawerAssignment {
  contentId: string;
  /** The original production_id as stored in the DB — used for all DB queries */
  productionId: string;
  productionType: string;
  content: Content;
  defaultDrawer: DefaultDrawerId | null;
  customDrawers: string[];
  rating: number | null;
  comment: string | null;
  rewatchCount: number;
  /** Quando o título entrou na gaveta padrão atual (a linha é recriada a cada troca). */
  defaultDrawerSince?: string | null;
}

interface PendingWatchedAssignment {
  content: Content;
  resolve: (result: { confirmed: boolean; rating?: number; comment?: string }) => void;
}

interface SetDefaultDrawerOptions {
  rating?: number;
  comment?: string;
}

interface DrawerContextType {
  refreshDrawers: () => Promise<void>;
  customDrawers: CustomDrawer[];
  addCustomDrawer: (drawer: Omit<CustomDrawer, 'id'>) => Promise<CustomDrawer>;
  removeCustomDrawer: (drawerId: string) => Promise<void>;
  
  assignments: ContentDrawerAssignment[];
  
  setDefaultDrawer: (content: Content, drawerId: DefaultDrawerId | null, options?: SetDefaultDrawerOptions) => Promise<void>;
  quickAddToWatch: (content: Content) => Promise<void>;
  getDefaultDrawer: (contentId: string) => DefaultDrawerId | null;
  
  addToCustomDrawer: (content: Content, drawerId: string) => Promise<void>;
  removeFromCustomDrawer: (contentId: string, drawerId: string) => Promise<void>;
  isInCustomDrawer: (contentId: string, drawerId: string) => boolean;
  
  setContentRating: (contentId: string, rating: number) => Promise<void>;
  getContentRating: (contentId: string) => number | null;
  setContentComment: (contentId: string, comment: string) => Promise<void>;
  getContentComment: (contentId: string) => string | null;
  
  getContentDrawers: (contentId: string) => { defaultDrawer: DefaultDrawerId | null; customDrawers: string[]; rating: number | null; comment: string | null; rewatchCount: number; defaultDrawerSince?: string | null };
  getDrawerContents: (drawerId: string) => Content[];
  reorderDrawerContents: (drawerId: string, orderedContentIds: string[]) => Promise<void>;
  isDefaultDrawer: (drawerId: string) => boolean;
  isLoading: boolean;

  pendingWatchedAssignment: PendingWatchedAssignment | null;
  confirmWatchedRating: (rating: number, comment: string) => void;
  cancelWatchedRating: () => void;

  incrementRewatch: (contentId: string) => Promise<void>;
  decrementRewatch: (contentId: string) => Promise<void>;
  getRewatchCount: (contentId: string) => number;
}

const DrawerContext = createContext<DrawerContextType | null>(null);

export function DrawerProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [customDrawers, setCustomDrawers] = useState<CustomDrawer[]>([]);
  const [assignments, setAssignments] = useState<ContentDrawerAssignment[]>([]);

  // Funil de crescimento (docs/crescimento.md): conta títulos guardados, por qualquer caminho.
  const funnelCount = useRef<{ userId: string | null; count: number | null }>({ userId: null, count: null });
  // posições manuais (arrastar para reordenar) por gaveta: { drawerId: { contentId: position } }
  const [drawerPositions, setDrawerPositions] = useState<Record<string, Record<string, number>>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [pendingWatchedAssignment, setPendingWatchedAssignment] = useState<PendingWatchedAssignment | null>(null);
  const writeLock = useRef(false);

  // Re-fetch from DB to ensure state is in sync
  const refetchAssignments = useCallback(async () => {
    if (!user) return;
    try {
      const { data: assignmentsData, error } = await supabase
        .from('user_drawer_assignments')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error refetching assignments:', error);
        return;
      }

      const assignmentMap = new Map<string, ContentDrawerAssignment>();
      const positions: Record<string, Record<string, number>> = {};

      (assignmentsData || []).forEach(a => {
        const content = normalizeStoredContent(a.production_data, {
          productionId: String(a.production_id),
          productionType: String(a.production_type),
        });
        const contentKey = content.id;

        const rating = a.rating as number | null;
        const comment = a.comment as string | null;
        const rewatchCount = (a.rewatch_count as number | null) ?? 0;

        const pos = a.position as number | null | undefined;
        if (typeof pos === 'number') {
          const drawerKey = String(a.drawer_id);
          positions[drawerKey] = positions[drawerKey] || {};
          positions[drawerKey][contentKey] = pos;
        }


        
        const existing = assignmentMap.get(contentKey);
        if (existing) {
          if (DEFAULT_DRAWER_IDS.includes(a.drawer_id as DefaultDrawerId)) {
            existing.defaultDrawer = a.drawer_id as DefaultDrawerId;
            existing.defaultDrawerSince = (a.created_at as string | null) ?? null;
            if (a.drawer_id === 'watched') {
              existing.rating = rating;
              existing.comment = comment;
              existing.rewatchCount = rewatchCount;
            }
          } else {
            existing.customDrawers.push(a.drawer_id);
          }
        } else {
          assignmentMap.set(contentKey, {
            contentId: content.id,
            productionId: String(a.production_id),
            productionType: String(a.production_type),
            content,
            defaultDrawer: DEFAULT_DRAWER_IDS.includes(a.drawer_id as DefaultDrawerId) 
              ? a.drawer_id as DefaultDrawerId 
              : null,
            customDrawers: DEFAULT_DRAWER_IDS.includes(a.drawer_id as DefaultDrawerId) 
              ? [] 
              : [a.drawer_id],
            rating: a.drawer_id === 'watched' ? rating : null,
            comment: a.drawer_id === 'watched' ? comment : null,
            rewatchCount: a.drawer_id === 'watched' ? rewatchCount : 0,
            defaultDrawerSince: DEFAULT_DRAWER_IDS.includes(a.drawer_id as DefaultDrawerId) ? ((a.created_at as string | null) ?? null) : null,
          });
        }
      });

      setAssignments(Array.from(assignmentMap.values()));
      setDrawerPositions(positions);
    } catch (error) {
      console.error('Error refetching assignments:', error);
    }
  }, [user]);

  const refreshDrawers = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('user_custom_drawers').select('*').eq('user_id', user.id);
    if (error) throw error;
    setCustomDrawers((data || []).map(d => ({ id: d.id, name: d.name, icon: d.icon,
      color: '#6366f1', shared_permission: d.shared_permission || 'open',
      visibility: toDrawerVisibility(d.visibility), public_slug: d.public_slug })));
    await refetchAssignments();
  }, [user, refetchAssignments]);

  // Fetch initial data when user is authenticated
  useEffect(() => {
    if (!user) {
      setCustomDrawers([]);
      setAssignments([]);
      setIsLoading(false);
      return;
    }

    const fetchData = async () => {
      setIsLoading(true);
      try {
        // Fetch custom drawers
        const { data: drawersData, error: drawersError } = await supabase
          .from('user_custom_drawers')
          .select('*')
          .eq('user_id', user.id);

        if (drawersError) throw drawersError;

        const fetchedDrawers: CustomDrawer[] = (drawersData || []).map(d => ({
          id: d.id,
          name: d.name,
          icon: d.icon,
          color: '#6366f1',
          shared_permission: d.shared_permission || 'open',
          visibility: toDrawerVisibility(d.visibility),
          public_slug: d.public_slug,
        }));
        setCustomDrawers(fetchedDrawers);

        await refetchAssignments();
      } catch (error) {
        console.error('Error fetching drawer data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [user, refetchAssignments]);

  useEffect(() => {
    if (!user || isLoading) return;
    const activatedKey = `gavetta:activated:${user.id}`;
    const current = assignments.length;
    const tracker = funnelCount.current;
    if (tracker.userId !== user.id) {
      // Primeira contagem desta pessoa nesta sessão: só registra a base.
      funnelCount.current = { userId: user.id, count: current };
      if (current >= 5) {
        try { localStorage.setItem(activatedKey, "1"); } catch { /* ignore */ }
      }
      return;
    }
    let activated = false;
    try { activated = localStorage.getItem(activatedKey) === "1"; } catch { /* ignore */ }
    for (const event of funnelEvents(tracker.count, current, activated)) {
      trackEvent(event.name, event.params);
      if (event.name === "activation_5_titles") {
        try { localStorage.setItem(activatedKey, "1"); } catch { /* ignore */ }
      }
    }
    funnelCount.current = { userId: user.id, count: current };
  }, [user, isLoading, assignments.length]);

  const isDefaultDrawer = (drawerId: string): boolean => {
    return DEFAULT_DRAWER_IDS.includes(drawerId as DefaultDrawerId);
  };

  // Helper function to enrich content with full TMDB data
  const enrichContent = async (content: Content): Promise<Content> => {
    const needsEnrichment = !content.genres?.length || !content.director || !content.availableOn?.length || !content.originalTitle;
    if (!needsEnrichment) return content;

    const parsedId = extractTmdbInfoFromId(content.id);
    if (!parsedId) return content;

    const { mediaType, tmdbId: numericId } = parsedId;

    try {
      if (mediaType === 'movie') {
        const [details, credits, providers] = await Promise.all([
          getMovieDetails(numericId),
          getMovieCredits(numericId),
          getMovieWatchProviders(numericId)
        ]);

        const director = credits.crew.find(c => c.job === 'Director');

        return {
          ...content,
          id: `movie-${numericId}`,
          originalTitle: (details as unknown as { original_title?: string }).original_title || content.originalTitle,
          genres: details.genres.map(g => g.name),
          director: director?.name || content.director,
          cast: credits.cast.slice(0, 10).map(c => c.name),
          availableOn: extractStreamingNames(providers),
          watchProviderLogos: extractStreamingLogos(providers),
          watchProvidersLink: providers?.link || undefined,
          isInTheaters: details.isInTheaters,
          runtime: details.runtime || content.runtime,
        };
      } else {
        const [details, credits, providers] = await Promise.all([
          getTVDetails(numericId),
          getTVCredits(numericId),
          getTVWatchProviders(numericId)
        ]);

        return {
          ...content,
          id: `tv-${numericId}`,
          originalTitle: (details as unknown as { original_name?: string }).original_name || content.originalTitle,
          genres: details.genres.map(g => g.name),
          director: details.created_by?.[0]?.name || content.director,
          cast: credits.cast.slice(0, 10).map(c => c.name),
          availableOn: extractStreamingNames(providers),
          watchProviderLogos: extractStreamingLogos(providers),
          watchProvidersLink: providers?.link || undefined,
          runtime: extractTvRuntime(details) || content.runtime,
        };
      }
    } catch (error) {
      console.error('Error enriching content:', error);
      return content;
    }
  };

  function extractTvRuntime(details: { episode_run_time?: number[] }): number | undefined {
    const runtimes = (details.episode_run_time || []).filter((t) => t > 0);
    if (runtimes.length === 0) return undefined;
    return Math.round(runtimes.reduce((a, b) => a + b, 0) / runtimes.length);
  }

  const getCanonicalContentKey = (content: Content) => {
    const parsed = extractTmdbInfoFromId(content.id);
    if (parsed) {
      return {
        productionId: `${parsed.mediaType}-${parsed.tmdbId}`,
        productionType: parsed.mediaType,
        legacyProductionIds: [
          `${parsed.tmdbId}`,
          `${parsed.mediaType}-${parsed.tmdbId}`,
          `tmdb-${parsed.mediaType}-${parsed.tmdbId}`,
        ],
      };
    }

    const productionType = content.type === 'movie' ? 'movie' : 'tv';
    return {
      productionId: content.id,
      productionType,
      legacyProductionIds: [content.id],
    };
  };

  const getAssignmentByContentId = (contentId: string) => assignments.find(a => a.contentId === contentId);

  const deleteDefaultDrawerAssignments = useCallback(async (userId: string, content: Content) => {
    const { productionId, productionType, legacyProductionIds } = getCanonicalContentKey(content);
    const assignment = getAssignmentByContentId(content.id);
    const candidateIds = Array.from(new Set([
      ...legacyProductionIds,
      assignment?.productionId,
      content.id,
    ].filter(Boolean) as string[]));

    for (const candidateId of candidateIds) {
      for (const defaultId of DEFAULT_DRAWER_IDS) {
        const { error } = await supabase
          .from('user_drawer_assignments')
          .delete()
          .eq('user_id', userId)
          .eq('production_id', candidateId)
          .eq('drawer_id', defaultId);

        if (error) {
          console.error(`Error deleting default assignment ${defaultId} for production_id=${candidateId}:`, error);
        }
      }
    }

    return { productionId, productionType };
  }, [assignments]);

  // Internal function to actually save to watched drawer with rating
  const saveToWatchedDrawer = useCallback(async (content: Content, rating: number, comment: string) => {
    if (!user) return;

    const enrichedContent = await enrichContent(content);

    writeLock.current = true;
    try {
      const { productionId, productionType } = await deleteDefaultDrawerAssignments(user.id, enrichedContent);

      const { error } = await supabase
        .from('user_drawer_assignments')
        .insert({
          user_id: user.id,
          drawer_id: 'watched',
          production_id: productionId,
          production_type: productionType,
          production_data: enrichedContent as unknown as Json,
          rating,
          comment: comment || null
        });

      if (error) {
        console.error('Error inserting watched assignment:', error);
        throw error;
      }

      await refetchAssignments();
    } catch (error) {
      console.error('Error saving to watched drawer:', error);
    } finally {
      writeLock.current = false;
    }
  }, [user, deleteDefaultDrawerAssignments, refetchAssignments]);

  const getReusableCompletedSeriesRating = useCallback(async (content: Content): Promise<number | null> => {
    if (!user) return null;
    const parsed = extractTmdbInfoFromId(content.id);
    if (!parsed || parsed.mediaType !== 'tv') return null;

    try {
      const [details, watchedResult, ratingsResult] = await Promise.all([
        getTVDetails(parsed.tmdbId),
        supabase
          .from('watched_episodes')
          .select('episode_number', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('tmdb_tv_id', parsed.tmdbId),
        supabase
          .from('episode_ratings')
          .select('season_number, episode_number, rating')
          .eq('user_id', user.id)
          .eq('tmdb_tv_id', parsed.tmdbId),
      ]);

      if (watchedResult.error || ratingsResult.error) return null;
      const totalEpisodes = details.number_of_episodes ?? 0;
      if (totalEpisodes <= 0 || (watchedResult.count ?? 0) < totalEpisodes) return null;

      const ratings = new Map<string, number>();
      ratingsResult.data?.forEach((row) => {
        ratings.set(makeKey(row.season_number, row.episode_number), row.rating);
      });
      const seasonNumbers = details.seasons
        .filter((season) => season.season_number > 0)
        .map((season) => season.season_number);
      const effective = getEffectiveSeriesRating(ratings, seasonNumbers).value;
      if (effective == null) return null;
      return Math.min(10, Math.max(1, Math.round(effective)));
    } catch (error) {
      console.error('Error reusing completed series rating:', error);
      return null;
    }
  }, [user]);

  const setDefaultDrawer = useCallback(async (
    content: Content,
    drawerId: DefaultDrawerId | null,
    options?: SetDefaultDrawerOptions
  ) => {
    if (!user) return;

    if (drawerId === 'watched') {
      const reusableRating = options?.rating ?? await getReusableCompletedSeriesRating(content);
      if (reusableRating !== null) {
        await saveToWatchedDrawer(content, reusableRating, options?.comment || '');
        return;
      }
      return new Promise<void>((resolve) => {
        setPendingWatchedAssignment({
          content,
          resolve: async (result) => {
            setPendingWatchedAssignment(null);
            if (result.confirmed && result.rating !== undefined) {
              await saveToWatchedDrawer(content, result.rating, result.comment || '');
            }
            resolve();
          }
        });
      });
    }

    const enrichedContent = drawerId ? await enrichContent(content) : content;

    writeLock.current = true;
    try {
      const { productionId, productionType } = await deleteDefaultDrawerAssignments(user.id, enrichedContent);

      if (drawerId) {
        const { error } = await supabase
          .from('user_drawer_assignments')
          .insert({
            user_id: user.id,
            drawer_id: drawerId,
            production_id: productionId,
            production_type: productionType,
            production_data: enrichedContent as unknown as Json
          });

        if (error) {
          console.error('Error inserting default drawer assignment:', error);
          throw error;
        }
      }

      await refetchAssignments();
    } catch (error) {
      console.error('Error setting default drawer:', error);
    } finally {
      writeLock.current = false;
    }
  }, [user, saveToWatchedDrawer, refetchAssignments, deleteDefaultDrawerAssignments, getReusableCompletedSeriesRating]);

  const quickAddToWatch = useCallback(async (content: Content) => {
    if (!user) throw new Error('Authentication required');

    const normalizedContent = normalizeStoredContent(content, {
      productionId: content.id,
      productionType: content.type,
    });
    const { productionId, productionType, legacyProductionIds } = getCanonicalContentKey(normalizedContent);
    const previousAssignments = assignments;
    const existing = getAssignmentByContentId(normalizedContent.id);
    const candidateIds = Array.from(new Set([
      ...legacyProductionIds,
      existing?.productionId,
      normalizedContent.id,
    ].filter(Boolean) as string[]));

    const optimisticAssignment: ContentDrawerAssignment = {
      contentId: normalizedContent.id,
      productionId,
      productionType,
      content: normalizedContent,
      defaultDrawer: 'to-watch',
      customDrawers: existing?.customDrawers ?? [],
      rating: null,
      comment: null,
      rewatchCount: 0,
    };

    const previousToWatchPositions = drawerPositions['to-watch'];
    const nextToWatchPositions = Object.fromEntries(
      Object.entries(previousToWatchPositions || {})
        .filter(([contentId]) => contentId !== normalizedContent.id)
        .map(([contentId, position]) => [contentId, position + 1])
    );
    nextToWatchPositions[normalizedContent.id] = 0;

    setAssignments((current) => [
      optimisticAssignment,
      ...current.filter((assignment) => assignment.contentId !== normalizedContent.id),
    ]);
    setDrawerPositions((current) => ({
      ...current,
      'to-watch': nextToWatchPositions,
    }));

    const { error } = await supabase.rpc('quick_add_to_watch', {
      _candidate_ids: candidateIds,
      _production_data: normalizedContent as unknown as Json,
      _production_id: productionId,
      _production_type: productionType,
    });

    if (error) {
      setAssignments(previousAssignments);
      setDrawerPositions((current) => {
        const restored = { ...current };
        if (previousToWatchPositions) {
          restored['to-watch'] = previousToWatchPositions;
        } else {
          delete restored['to-watch'];
        }
        return restored;
      });
      throw error;
    }

    void enrichContent(normalizedContent).then(async (enrichedContent) => {
      if (enrichedContent === normalizedContent) return;
      const { error: updateError } = await supabase
        .from('user_drawer_assignments')
        .update({ production_data: enrichedContent as unknown as Json })
        .eq('user_id', user.id)
        .eq('drawer_id', 'to-watch')
        .eq('production_id', productionId);

      if (!updateError) {
        setAssignments((current) => current.map((assignment) =>
          assignment.contentId === normalizedContent.id
            ? { ...assignment, content: enrichedContent }
            : assignment
        ));
      }
    }).catch((error) => console.error('Error enriching quick-start content:', error));
  }, [assignments, drawerPositions, user]);

  const confirmWatchedRating = useCallback((rating: number, comment: string) => {
    if (pendingWatchedAssignment) {
      pendingWatchedAssignment.resolve({ confirmed: true, rating, comment });
    }
  }, [pendingWatchedAssignment]);

  const cancelWatchedRating = useCallback(() => {
    if (pendingWatchedAssignment) {
      pendingWatchedAssignment.resolve({ confirmed: false });
    }
  }, [pendingWatchedAssignment]);

  const getDefaultDrawer = (contentId: string): DefaultDrawerId | null => {
    return assignments.find(a => a.contentId === contentId)?.defaultDrawer || null;
  };

  const addToCustomDrawer = useCallback(async (content: Content, drawerId: string) => {
    if (!user) return;

    const enrichedContent = await enrichContent(content);
    const { productionId, productionType } = getCanonicalContentKey(enrichedContent);

    writeLock.current = true;
    try {
      const { error } = await supabase
        .from('user_drawer_assignments')
        .insert({
          user_id: user.id,
          drawer_id: drawerId,
          production_id: productionId,
          production_type: productionType,
          production_data: enrichedContent as unknown as Json
        });

      if (error) {
        console.error('Error adding to custom drawer:', error);
        throw error;
      }

      await refetchAssignments();
    } catch (error) {
      console.error('Error adding to custom drawer:', error);
    } finally {
      writeLock.current = false;
    }
  }, [user, refetchAssignments]);

  const removeFromCustomDrawer = useCallback(async (contentId: string, drawerId: string) => {
    if (!user) return;

    const assignment = assignments.find(a => a.contentId === contentId);
    if (!assignment) return;

    writeLock.current = true;
    try {
      const { error } = await supabase
        .from('user_drawer_assignments')
        .delete()
        .eq('user_id', user.id)
        .eq('production_id', assignment.productionId)
        .eq('production_type', assignment.productionType)
        .eq('drawer_id', drawerId);

      if (error) {
        console.error('Error removing from custom drawer:', error);
        throw error;
      }

      await refetchAssignments();
    } catch (error) {
      console.error('Error removing from custom drawer:', error);
    } finally {
      writeLock.current = false;
    }
  }, [user, assignments, refetchAssignments]);

  const isInCustomDrawer = (contentId: string, drawerId: string): boolean => {
    return assignments.find(a => a.contentId === contentId)?.customDrawers.includes(drawerId) || false;
  };

  const getContentDrawers = (contentId: string) => {
    const assignment = assignments.find(a => a.contentId === contentId);
    return {
      defaultDrawer: assignment?.defaultDrawer || null,
      customDrawers: assignment?.customDrawers || [],
      rating: assignment?.rating || null,
      comment: assignment?.comment || null,
      rewatchCount: assignment?.rewatchCount || 0,
      defaultDrawerSince: assignment?.defaultDrawerSince ?? null,
    };
  };

  const getContentRating = (contentId: string): number | null => {
    return assignments.find(a => a.contentId === contentId)?.rating || null;
  };

  const getContentComment = (contentId: string): string | null => {
    return assignments.find(a => a.contentId === contentId)?.comment || null;
  };

  const setContentRating = useCallback(async (contentId: string, rating: number) => {
    if (!user) return;

    const assignment = assignments.find(a => a.contentId === contentId);
    if (!assignment) {
      console.warn(`setContentRating: no assignment found for ${contentId}`);
      return;
    }
    
    if (assignment.defaultDrawer !== 'watched') {
      console.warn(`setContentRating: content ${contentId} is not in 'watched' drawer (currently in '${assignment.defaultDrawer}')`);
      return;
    }

    writeLock.current = true;
    try {
      const { error } = await supabase
        .from('user_drawer_assignments')
        .update({ rating })
        .eq('user_id', user.id)
        .eq('production_id', assignment.productionId)
        .eq('production_type', assignment.productionType)
        .eq('drawer_id', 'watched');

      if (error) {
        console.error('Error setting rating:', error);
        throw error;
      }

      await refetchAssignments();
    } catch (error) {
      console.error('Error setting rating:', error);
    } finally {
      writeLock.current = false;
    }
  }, [user, assignments, refetchAssignments]);

  const setContentComment = useCallback(async (contentId: string, comment: string) => {
    if (!user) return;

    const assignment = assignments.find(a => a.contentId === contentId);
    if (!assignment) {
      console.warn(`setContentComment: no assignment found for ${contentId}`);
      return;
    }

    const drawerId = assignment.defaultDrawer === 'watched'
      ? 'watched'
      : assignment.defaultDrawer || assignment.customDrawers[0];

    if (!drawerId) {
      console.warn(`setContentComment: no drawer found for ${contentId}`);
      return;
    }

    writeLock.current = true;
    try {
      const { error } = await supabase
        .from('user_drawer_assignments')
        .update({ comment })
        .eq('user_id', user.id)
        .eq('production_id', assignment.productionId)
        .eq('production_type', assignment.productionType)
        .eq('drawer_id', drawerId);

      if (error) {
        console.error('Error setting comment:', error);
        throw error;
      }

      await refetchAssignments();
    } catch (error) {
      console.error('Error setting comment:', error);
    } finally {
      writeLock.current = false;
    }
  }, [user, assignments, refetchAssignments]);

  const getRewatchCount = (contentId: string): number => {
    return assignments.find(a => a.contentId === contentId)?.rewatchCount || 0;
  };

  const updateRewatchCount = useCallback(async (contentId: string, delta: number) => {
    if (!user) return;
    const assignment = assignments.find(a => a.contentId === contentId);
    if (!assignment || assignment.defaultDrawer !== 'watched') return;

    const newCount = Math.max(0, (assignment.rewatchCount || 0) + delta);

    // Optimistic
    setAssignments(prev =>
      prev.map(a => (a.contentId === contentId ? { ...a, rewatchCount: newCount } : a))
    );

    try {
      const { error } = await supabase
        .from('user_drawer_assignments')
        .update({ rewatch_count: newCount })
        .eq('user_id', user.id)
        .eq('production_id', assignment.productionId)
        .eq('production_type', assignment.productionType)
        .eq('drawer_id', 'watched');
      if (error) throw error;
    } catch (err) {
      console.error('Error updating rewatch count:', err);
      await refetchAssignments();
    }
  }, [user, assignments, refetchAssignments]);

  const incrementRewatch = useCallback((contentId: string) => updateRewatchCount(contentId, 1), [updateRewatchCount]);
  const decrementRewatch = useCallback((contentId: string) => updateRewatchCount(contentId, -1), [updateRewatchCount]);


  const getDrawerContents = (drawerId: string): Content[] => {
    const list = isDefaultDrawer(drawerId)
      ? assignments.filter(a => a.defaultDrawer === drawerId)
      : assignments.filter(a => a.customDrawers.includes(drawerId));

    const positions = drawerPositions[drawerId] || {};
    return list
      .map((a, index) => ({ a, index }))
      .sort((x, y) => {
        const px = positions[x.a.contentId];
        const py = positions[y.a.contentId];
        if (px !== undefined && py !== undefined) return px - py;
        if (px !== undefined) return -1;
        if (py !== undefined) return 1;
        return x.index - y.index;
      })
      .map(({ a }) => a.content);
  };

  /** Salva a ordem manual dos itens de uma gaveta (arrastar para cima/baixo). */
  const reorderDrawerContents = useCallback(async (drawerId: string, orderedContentIds: string[]) => {
    if (!user) return;

    const nextPositions: Record<string, number> = {};
    orderedContentIds.forEach((id, i) => { nextPositions[id] = i; });
    setDrawerPositions(prev => ({ ...prev, [drawerId]: nextPositions }));

    try {
      const productionIds = orderedContentIds.map((contentId) => {
        const assignment = assignments.find(a => a.contentId === contentId);
        return assignment?.productionId;
      });

      if (productionIds.some((productionId) => !productionId)) {
        throw new Error('Não foi possível identificar todos os títulos desta gavetta.');
      }

      const { error } = await supabase.rpc('reorder_user_drawer', {
        _drawer_id: drawerId,
        _production_ids: productionIds as string[],
      });

      if (error) throw error;
    } catch (error) {
      console.error('Error reordering drawer contents:', error);
      await refetchAssignments();
    }
  }, [user, assignments, refetchAssignments]);


  const addCustomDrawer = useCallback(async (drawer: Omit<CustomDrawer, 'id'>): Promise<CustomDrawer> => {
    if (!user) {
      throw new Error('User not authenticated');
    }

    const { data, error } = await supabase
      .from('user_custom_drawers')
      .insert({
        user_id: user.id,
        name: drawer.name,
        icon: drawer.icon,
        visibility: drawer.visibility ?? DEFAULT_DRAWER_VISIBILITY,
      })
      .select()
      .single();

    if (error) throw error;

    const newDrawer: CustomDrawer = {
      id: data.id,
      name: data.name,
      icon: data.icon,
      color: drawer.color,
      shared_permission: data.shared_permission || 'open',
      visibility: toDrawerVisibility(data.visibility),
      public_slug: data.public_slug,
    };

    setCustomDrawers(prev => [...prev, newDrawer]);
    return newDrawer;
  }, [user]);

  const removeCustomDrawer = useCallback(async (drawerId: string) => {
    if (!user) return;

    try {
      const { error: drawerError } = await supabase
        .from('user_custom_drawers')
        .delete()
        .eq('id', drawerId)
        .eq('user_id', user.id);

      if (drawerError) throw drawerError;

      await supabase
        .from('user_drawer_assignments')
        .delete()
        .eq('user_id', user.id)
        .eq('drawer_id', drawerId);

      setCustomDrawers(prev => prev.filter(d => d.id !== drawerId));
      await refetchAssignments();
    } catch (error) {
      console.error('Error removing custom drawer:', error);
    }
  }, [user, refetchAssignments]);

  return (
    <DrawerContext.Provider value={{
      customDrawers,
      addCustomDrawer,
      refreshDrawers,
      removeCustomDrawer,
      assignments,
      setDefaultDrawer,
      quickAddToWatch,
      getDefaultDrawer,
      addToCustomDrawer,
      removeFromCustomDrawer,
      isInCustomDrawer,
      getContentDrawers,
      getDrawerContents,
      reorderDrawerContents,
      isDefaultDrawer,
      isLoading,
      setContentRating,
      getContentRating,
      setContentComment,
      getContentComment,
      pendingWatchedAssignment,
      confirmWatchedRating,
      cancelWatchedRating,
      incrementRewatch,
      decrementRewatch,
      getRewatchCount,
    }}>
      {children}
    </DrawerContext.Provider>
  );
}

export function useDrawers() {
  const context = useContext(DrawerContext);
  if (!context) {
    throw new Error('useDrawers must be used within a DrawerProvider');
  }
  return context;
}

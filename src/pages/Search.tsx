import { useState, useEffect, useRef, useCallback } from "react";
import { Helmet } from "react-helmet-async";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search as SearchIcon, Film, Tv, Loader2, X, User } from "lucide-react";
import { ContentCard } from "@/components/ContentCard";
import { ContentDetailDialog } from "@/components/ContentDetailDialog";
import { PremiumGate } from "@/components/premium/PremiumGate";
import { CuratedDrawersDialog } from "@/components/CuratedDrawersDialog";
import { Button } from "@/components/ui/button";
import { Archive, Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { DestinyDrawerCard } from "@/components/DestinyDrawerCard";
import { OscarEntryButton } from "@/components/oscar/OscarEntryButton";
import { DestinyDrawerDialog } from "@/components/DestinyDrawerDialog";
import { Content } from "@/lib/mockData";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { MyStreamingFilter } from "@/components/MyStreamingFilter";
import { useMyStreamingFilter, useStreamingServices } from "@/hooks/useStreamingServices";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useGavettaPlusEnabled } from "@/lib/gavettaPlus";
import { 
  searchAll, 
  getTMDBImageUrl, 
  getTMDBProfileUrl,
  TMDBMovie, 
  TMDBTVShow,
  TMDBPersonCredit,
  getMovieWatchProviders,
  getTVWatchProviders,
  extractStreamingNames,
  extractStreamingLogos,
  getMovieDetails,
  getTVDetails,
  getMovieCredits,
  getTVCredits,
  discoverMovies,
  discoverTVShows,
  MOVIE_GENRES,
  searchPerson,
  getPersonCredits,
  mapGenreIdsToNames,
} from "@/lib/tmdb";

type FilterType = 'all' | 'movies' | 'series' | 'genre';

interface ActiveFilter {
  type: FilterType;
  genreId?: number;
  genreName?: string;
}

interface PersonResult {
  id: number;
  name: string;
  profile_path: string | null;
}

// Converter resultado TMDB Movie para o formato Content (com popularity para ordenação)
function tmdbMovieToContent(movie: TMDBMovie): Content & { popularity: number } {
  return {
    id: `movie-${movie.id}`,
    title: movie.title,
    originalTitle: movie.original_title,
    type: 'movie',
    posterUrl: getTMDBImageUrl(movie.poster_path),
    backdropUrl: movie.backdrop_path ? getTMDBImageUrl(movie.backdrop_path, 'original') : undefined,
    rating: movie.vote_average,
    releaseDate: movie.release_date || '',
    genres: mapGenreIdsToNames(movie.genre_ids || []),
    synopsis: movie.overview,
    isInDrawer: false,
    popularity: movie.popularity,
  };
}

// Converter resultado TMDB TV Show para o formato Content (com popularity para ordenação)
function tmdbTVToContent(tvShow: TMDBTVShow): Content & { popularity: number } {
  return {
    id: `tv-${tvShow.id}`,
    title: tvShow.name,
    originalTitle: tvShow.original_name,
    type: 'series',
    posterUrl: getTMDBImageUrl(tvShow.poster_path),
    backdropUrl: tvShow.backdrop_path ? getTMDBImageUrl(tvShow.backdrop_path, 'original') : undefined,
    rating: tvShow.vote_average,
    releaseDate: tvShow.first_air_date || '',
    genres: mapGenreIdsToNames(tvShow.genre_ids || []),
    synopsis: tvShow.overview,
    isInDrawer: false,
    popularity: tvShow.popularity,
  };
}

// Converter crédito de pessoa para Content
function personCreditToContent(credit: TMDBPersonCredit): Content & { popularity: number } {
  return {
    id: `${credit.media_type === 'movie' ? 'movie' : 'tv'}-${credit.id}`,
    title: credit.title || credit.name || '',
    originalTitle: credit.original_title || credit.original_name,
    type: credit.media_type === 'movie' ? 'movie' : 'series',
    posterUrl: getTMDBImageUrl(credit.poster_path),
    backdropUrl: credit.backdrop_path ? getTMDBImageUrl(credit.backdrop_path, 'original') : undefined,
    rating: credit.vote_average,
    releaseDate: credit.release_date || credit.first_air_date || '',
    genres: mapGenreIdsToNames(credit.genre_ids || []),
    synopsis: credit.overview || '',
    isInDrawer: false,
    popularity: credit.popularity ?? 0,
  };
}

export default function Search() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedContent, setSelectedContent] = useState<Content | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<Content[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingProviders, setIsLoadingProviders] = useState(false);
  const [activeFilter, setActiveFilter] = useState<ActiveFilter | null>(null);
  const [showGenres, setShowGenres] = useState(false);
  const [destinyOpen, setDestinyOpen] = useState(false);
  const [curatedOpen, setCuratedOpen] = useState(false);
  const [myStreamingsOnly, setMyStreamingsOnly] = useState(false);
  const { isPremium } = useIsPremium();
  const { enabled: plusEnabled, isLoading: plusLoading } = useGavettaPlusEnabled();
  const { ids: myProviderIds } = useStreamingServices();
  const filteringMyStreamings = myStreamingsOnly && isPremium && plusEnabled;
  const streamingFilter = useMyStreamingFilter(searchResults, filteringMyStreamings);
  const visibleResults = filteringMyStreamings ? searchResults.filter(c => streamingFilter.matches.has(c.id)) : searchResults;

  // Person search state
  const [personSuggestions, setPersonSuggestions] = useState<PersonResult[]>([]);
  const [selectedPerson, setSelectedPerson] = useState<PersonResult | null>(null);

  // Unified debounced search — title + person in parallel
  useEffect(() => {
    if (!searchQuery.trim()) {
      if (!activeFilter && !filteringMyStreamings) {
        setSearchResults([]);
      }
      setPersonSuggestions([]);
      setSelectedPerson(null);
      return;
    }

    // If a person is already selected, don't re-search
    if (selectedPerson) return;

    const timeoutId = setTimeout(async () => {
      setIsLoading(true);
      try {
        const [{ movies, tvShows }, people] = await Promise.all([
          searchAll(searchQuery),
          searchPerson(searchQuery),
        ]);
        enrichedIds.current.clear();

        const movieResults = movies.map(tmdbMovieToContent);
        const tvResults = tvShows.map(tmdbTVToContent);
        
        if (activeFilter?.type === 'movies') {
          setSearchResults(movieResults.sort((a, b) => b.popularity - a.popularity));
        } else if (activeFilter?.type === 'series') {
          setSearchResults(tvResults.sort((a, b) => b.popularity - a.popularity));
        } else {
          const combined = [...movieResults, ...tvResults].sort((a, b) => b.popularity - a.popularity);
          setSearchResults(combined);
        }

        // Show person suggestions if found
        setPersonSuggestions(people.length > 0 ? people.slice(0, 3) : []);
      } catch (error) {
        console.error('Erro ao buscar conteúdo:', error);
        setSearchResults([]);
        setPersonSuggestions([]);
      } finally {
        setIsLoading(false);
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [searchQuery, activeFilter, selectedPerson]);

  const selectPerson = async (person: PersonResult) => {
    setSelectedPerson(person);
    setPersonSuggestions([]);
    setIsLoading(true);
    try {
      const credits = await getPersonCredits(person.id);
      const filtered = credits
        .filter(c => c.poster_path)
        .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
      
      // Dedupe by id+media_type
      const seen = new Set<string>();
      const deduped = filtered.filter(c => {
        const key = `${c.media_type}-${c.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      setSearchResults(deduped.map(personCreditToContent));
      enrichedIds.current.clear();
    } catch (error) {
      console.error('Erro ao buscar créditos:', error);
      setSearchResults([]);
    } finally {
      setIsLoading(false);
    }
  };

  const clearPersonSelection = () => {
    setSelectedPerson(null);
    setPersonSuggestions([]);
    // Re-trigger search
    const query = searchQuery;
    setSearchQuery('');
    setTimeout(() => setSearchQuery(query), 0);
  };

  // Carregar conteúdo quando filtro muda (sem busca)
  useEffect(() => {
    if (selectedPerson) return;
    if (searchQuery.trim()) return;
    
    if (!activeFilter && !filteringMyStreamings) {
      setSearchResults([]);
      return;
    }

    const loadFilteredContent = async () => {
      enrichedIds.current.clear();
      setIsLoading(true);
      try {
        const providerOptions = filteringMyStreamings ? { watchProviderIds: myProviderIds } : {};
        if (filteringMyStreamings && !myProviderIds.length) { setSearchResults([]); return; }
        if (activeFilter?.type === 'movies') {
          const movies = await discoverMovies(providerOptions);
          setSearchResults(movies.map(tmdbMovieToContent));
        } else if (activeFilter?.type === 'series') {
          const tvShows = await discoverTVShows(providerOptions);
          setSearchResults(tvShows.map(tmdbTVToContent));
        } else if (activeFilter?.type === 'genre' && activeFilter.genreId) {
          const [movies, tvShows] = await Promise.all([
            discoverMovies({ genreId: activeFilter.genreId, ...providerOptions }),
            discoverTVShows({ genreId: activeFilter.genreId, ...providerOptions })
          ]);
          const movieResults = movies.map(tmdbMovieToContent);
          const tvResults = tvShows.map(tmdbTVToContent);
          const combined: Content[] = [];
          const maxLen = Math.max(movieResults.length, tvResults.length);
          for (let i = 0; i < maxLen; i++) {
            if (movieResults[i]) combined.push(movieResults[i]);
            if (tvResults[i]) combined.push(tvResults[i]);
          }
          setSearchResults(combined);
        } else if (filteringMyStreamings) {
          const [movies, shows] = await Promise.all([discoverMovies(providerOptions), discoverTVShows(providerOptions)]);
          setSearchResults([...movies.map(tmdbMovieToContent), ...shows.map(tmdbTVToContent)].sort((a,b) => b.popularity-a.popularity));
        }
      } catch (error) {
        console.error('Erro ao carregar conteúdo filtrado:', error);
        setSearchResults([]);
      } finally {
        setIsLoading(false);
      }
    };

    loadFilteredContent();
  }, [activeFilter, searchQuery, selectedPerson, filteringMyStreamings, myProviderIds.join(',')]);

  // Enriquecer resultados com streaming providers, logos e duração em lotes
  const enrichmentRef = useRef(0);
  const enrichedIds = useRef(new Set<string>());
  useEffect(() => {
    if (searchResults.length === 0) {
      enrichedIds.current.clear();
      return;
    }

    const toEnrich = searchResults.filter(r => !enrichedIds.current.has(r.id));
    if (toEnrich.length === 0) return;
    toEnrich.forEach(r => enrichedIds.current.add(r.id));

    const batchId = ++enrichmentRef.current;
    const enrichResults = async () => {
      const batchSize = 20;

      for (let i = 0; i < toEnrich.length; i += batchSize) {
        if (enrichmentRef.current !== batchId) return;
        const batch = toEnrich.slice(i, i + batchSize);

        await Promise.all(batch.map(async (item) => {
          try {
            const tmdbId = parseInt(item.id.split('-')[1]);
            const isMovie = item.type === 'movie';
            const [providers, details] = await Promise.all([
              isMovie ? getMovieWatchProviders(tmdbId) : getTVWatchProviders(tmdbId),
              isMovie ? getMovieDetails(tmdbId).catch(() => null) : getTVDetails(tmdbId).catch(() => null),
            ]);

            const runtime = isMovie
              ? details?.runtime
              : details?.episode_run_time?.length
                ? Math.round(details.episode_run_time.reduce((a, b) => a + b, 0) / details.episode_run_time.length)
                : undefined;

            setSearchResults(prev => {
              const idx = prev.findIndex(r => r.id === item.id);
              if (idx === -1) return prev;
              const next = [...prev];
              next[idx] = {
                ...next[idx],
                availableOn: extractStreamingNames(providers),
                watchProviderLogos: extractStreamingLogos(providers),
                runtime,
                isInTheaters: isMovie ? details?.isInTheaters : undefined,
              };
              return next;
            });
          } catch { /* skip */ }
        }));
      }
    };

    enrichResults();
  }, [searchResults]);

  const handleFilterClick = (type: FilterType, genreId?: number, genreName?: string) => {
    if (type === 'genre' && !genreId) {
      setShowGenres(!showGenres);
      return;
    }
    
    if (activeFilter?.type === type && 
        (type !== 'genre' || activeFilter.genreId === genreId)) {
      setActiveFilter(null);
      setShowGenres(false);
    } else {
      setActiveFilter({ type, genreId, genreName });
      if (type === 'genre') {
        setShowGenres(false);
      }
    }
  };

  const clearFilter = () => {
    setActiveFilter(null);
    setShowGenres(false);
  };

  const handleCardClick = async (content: Content) => {
    setIsLoadingProviders(true);
    setSelectedContent(content);
    setIsDialogOpen(true);

    try {
      const tmdbId = parseInt(content.id.split('-')[1]);
      
      if (content.type === 'movie') {
        const [details, credits, providers] = await Promise.all([
          getMovieDetails(tmdbId),
          getMovieCredits(tmdbId),
          getMovieWatchProviders(tmdbId)
        ]);
        
        const director = credits.crew.find(c => c.job === 'Director');
        const streamingNames = extractStreamingNames(providers);
        
        setSelectedContent({
          ...content,
          genres: details.genres.map(g => g.name),
          director: director?.name,
          cast: credits.cast.slice(0, 10).map(c => c.name),
          availableOn: streamingNames.length > 0 ? streamingNames : undefined,
          isInTheaters: details.isInTheaters,
        });
      } else {
        const [details, credits, providers] = await Promise.all([
          getTVDetails(tmdbId),
          getTVCredits(tmdbId),
          getTVWatchProviders(tmdbId)
        ]);
        
        const streamingNames = extractStreamingNames(providers);
        
        setSelectedContent({
          ...content,
          genres: details.genres.map(g => g.name),
          director: details.created_by?.[0]?.name,
          cast: credits.cast.slice(0, 10).map(c => c.name),
          availableOn: streamingNames.length > 0 ? streamingNames : undefined
        });
      }
    } catch (error) {
      console.error('Erro ao buscar detalhes:', error);
    } finally {
      setIsLoadingProviders(false);
    }
  };

  const handleContentChange = (newContent: Content) => {
    setSelectedContent(newContent);
    setIsDialogOpen(true);
  };

  const isFilterActive = (type: FilterType, genreId?: number) => {
    if (!activeFilter) return false;
    if (type === 'genre') {
      return activeFilter.type === 'genre' && activeFilter.genreId === genreId;
    }
    return activeFilter.type === type;
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <Helmet>
        <title>Buscar filmes, séries e atores · Gavetta</title>
        <meta name="description" content="Encontre filmes, séries e artistas. Filtre por gênero e descubra o que está disponível em cada streaming." />
        <link rel="canonical" href="https://gavetta.com.br/search" />
        <meta property="og:title" content="Buscar · Gavetta" />
        <meta property="og:description" content="Filmes, séries e artistas em um só lugar." />
        <meta property="og:url" content="https://gavetta.com.br/search" />
      </Helmet>
      <Header />
      
      <main className="container mx-auto px-4 py-6 max-w-lg">
        <h1 className="font-heading text-3xl font-bold text-foreground mb-6">
          Buscar
        </h1>

        {/* Campo de Busca */}
        <div className="relative mb-3 rounded-lg bg-card/70 shadow-sm backdrop-blur-md transition-shadow duration-200 focus-within:shadow-md focus-within:ring-1 focus-within:ring-primary/30">
          <SearchIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar filmes, séries, atores..."
            aria-label="Buscar filmes, séries, atores"
            className="pl-10 pr-11 bg-transparent"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (selectedPerson) {
                setSelectedPerson(null);
              }
            }}
          />
          {searchQuery && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 text-muted-foreground"
              aria-label="Limpar busca"
              onClick={() => {
                setSearchQuery("");
                setSelectedPerson(null);
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Importar de link: em backlog — oculto para usuários finais (acesso apenas admin via /import) */}

        {/* Descobertas saem do caminho enquanto o usuário procura um título. */}
        {!searchQuery.trim() && !selectedPerson && (
        <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
        <div className="mb-6 space-y-3">
          {!plusLoading && <PremiumGate feature="magic_drawer">
            <DestinyDrawerCard onClick={() => setDestinyOpen(true)} />
          </PremiumGate>}
          {/* Coleções Gavetta: ver e seguir é grátis; personalizar é Gavetta+. */}
          <Button variant="outline" className="w-full justify-start border-accent/40" onClick={() => setCuratedOpen(true)}>
            <Archive className="mr-2 h-4 w-4 text-accent" />Coleções Gavetta <span className="ml-auto text-xs text-muted-foreground">MCU, Oscar e mais</span>
          </Button>
          <Button asChild variant="outline" className="w-full justify-start">
            <Link to="/?aba=explorar"><Compass className="mr-2 h-4 w-4 text-accent" />Explorar gavettas <span className="ml-auto text-xs text-muted-foreground">da comunidade</span></Link>
          </Button>
        </div>
        <OscarEntryButton />
        </div>
        )}
        <MyStreamingFilter checked={myStreamingsOnly} onChange={setMyStreamingsOnly} />

        {/* Person header — selected person */}
        {selectedPerson && (
          <div className="flex items-center gap-4 mb-6 p-4 rounded-lg bg-card border border-border">
            <Avatar className="h-16 w-16 rounded-lg">
              <AvatarImage 
                src={getTMDBProfileUrl(selectedPerson.profile_path)} 
                alt={selectedPerson.name}
                className="object-cover"
              />
              <AvatarFallback className="rounded-lg"><User className="h-8 w-8" /></AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <p className="text-sm text-muted-foreground">Filmes e séries com</p>
              <h3 className="font-heading text-xl font-bold text-foreground">{selectedPerson.name}</h3>
            </div>
            <button
              onClick={clearPersonSelection}
              className="p-2 rounded-full hover:bg-accent/10 transition-colors"
              aria-label="Limpar seleção de pessoa"
            >
              <X className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>
        )}

        {/* Filtro ativo */}
        {!selectedPerson && activeFilter && (
          <div className="flex items-center gap-2 mb-4">
            <span className="text-sm text-muted-foreground">Filtrando por:</span>
            <Badge 
              variant="default"
              className="px-3 py-1 cursor-pointer flex items-center gap-1"
              onClick={clearFilter}
            >
              {activeFilter.type === 'movies' && 'Filmes'}
              {activeFilter.type === 'series' && 'Séries'}
              {activeFilter.type === 'genre' && activeFilter.genreName}
              <X className="h-3 w-3" />
            </Badge>
          </div>
        )}

        {/* Navegação Rápida */}
        {!selectedPerson && (
          <div 
            className={`mb-6 transition-all duration-300 ease-out overflow-hidden ${
              searchQuery.trim() 
                ? 'opacity-0 max-h-0 mb-0' 
                : 'opacity-100 max-h-[500px]'
            }`}
          >
            <h3 className="font-heading text-lg font-semibold text-foreground mb-4">
              Navegação Rápida
            </h3>
            <div className="flex flex-wrap gap-2">
              <Badge
                variant={isFilterActive('movies') ? 'default' : 'outline'}
                className="px-4 py-2 cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
                onClick={() => handleFilterClick('movies')}
              >
                <Film className="h-4 w-4 mr-2" />
                Filmes
              </Badge>
              <Badge
                variant={isFilterActive('series') ? 'default' : 'outline'}
                className="px-4 py-2 cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
                onClick={() => handleFilterClick('series')}
              >
                <Tv className="h-4 w-4 mr-2" />
                Séries
              </Badge>
            </div>
            
            <div className="mt-4">
              <h4 className="text-sm font-medium text-muted-foreground mb-2">Gêneros</h4>
              <div className="flex flex-wrap gap-2">
                {MOVIE_GENRES.map((genre) => (
                  <Badge
                    key={genre.id}
                    variant={isFilterActive('genre', genre.id) ? 'default' : 'outline'}
                    className="px-3 py-1.5 cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors text-xs"
                    onClick={() => handleFilterClick('genre', genre.id, genre.name)}
                  >
                    {genre.name}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Loading */}
        {(isLoading || streamingFilter.isLoading) && (
          <div role="status" className="flex items-center justify-center gap-3 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            Buscando títulos…
          </div>
        )}

        {/* Resultados */}
        {streamingFilter.error && <p role="alert" className="text-sm text-destructive">Não foi possível conferir a disponibilidade. Tente novamente.</p>}
        {!isLoading && !streamingFilter.isLoading && visibleResults.length > 0 && (
          <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-200">
            <h3 className="font-heading text-lg font-semibold text-foreground mb-4">
              {selectedPerson
                ? `Resultados (${visibleResults.length})`
                : searchQuery 
                  ? `Resultados (${visibleResults.length})` 
                  : `Populares (${visibleResults.length})`
              }
            </h3>
            <div className="space-y-3">
              {visibleResults.map((content) => (
                <ContentCard
                  key={content.id}
                  content={content}
                  onClick={() => handleCardClick(content)}
                  skipProviderRefresh
                />
              ))}
            </div>
          </div>
        )}

        {!isLoading && !streamingFilter.isLoading && !streamingFilter.error && visibleResults.length === 0 && (searchQuery || activeFilter || filteringMyStreamings) && !selectedPerson && personSuggestions.length === 0 && (
          <div className="text-center py-12">
            <p className="text-muted-foreground">Nenhum resultado encontrado</p>
          </div>
        )}
        {/* Sugestões de pessoas depois dos títulos, sem disputar o topo da busca */}
        {!selectedPerson && personSuggestions.length > 0 && !isLoading && (
          <div className="mt-6 mb-4">
            <p className="text-xs text-muted-foreground mb-2">Você quis dizer a pessoa?</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {personSuggestions.map((person) => (
                <button
                  key={person.id}
                  onClick={() => selectPerson(person)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-card hover:bg-accent/10 transition-colors text-left shrink-0"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={getTMDBProfileUrl(person.profile_path)} alt={person.name} />
                    <AvatarFallback><User className="h-4 w-4" /></AvatarFallback>
                  </Avatar>
                  <span className="text-sm font-medium text-foreground whitespace-nowrap">{person.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

      </main>

      <BottomNav />
      <CuratedDrawersDialog open={curatedOpen} onOpenChange={setCuratedOpen} onSelectTitle={handleCardClick} />
      
      {selectedContent && (
        <ContentDetailDialog
          content={selectedContent}
          open={isDialogOpen}
          onOpenChange={setIsDialogOpen}
          onContentChange={handleContentChange}
        />
      )}

      {!plusLoading && (!plusEnabled || isPremium) && <DestinyDrawerDialog open={destinyOpen} onOpenChange={setDestinyOpen} />}
    </div>
  );
}

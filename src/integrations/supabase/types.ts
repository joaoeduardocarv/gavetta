export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      account_blocks: {
        Row: {
          blocked_by: string
          created_at: string
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_by: string
          created_at?: string
          reason?: string | null
          user_id: string
        }
        Update: {
          blocked_by?: string
          created_at?: string
          reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_blocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_comments: {
        Row: {
          activity_id: string
          body: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          body: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          activity_id?: string
          body?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_comments_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "user_drawer_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_likes: {
        Row: {
          activity_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_likes_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "user_drawer_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_notices: {
        Row: {
          audience: string
          created_at: string
          id: string
          message: string | null
          recipients: number
          sent_by: string
          title: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          created_at?: string
          id?: string
          message?: string | null
          recipients?: number
          sent_by: string
          title: string
        }
        Update: {
          audience?: string
          created_at?: string
          id?: string
          message?: string | null
          recipients?: number
          sent_by?: string
          title?: string
        }
        Relationships: []
      }
      billing_events: {
        Row: {
          created_at: string
          error: string | null
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          provider: string
          provider_event_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          event_type: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          provider?: string
          provider_event_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          provider?: string
          provider_event_id?: string
        }
        Relationships: []
      }
      billing_reconcile_dispatch: {
        Row: {
          endpoint: string
          id: boolean
          token: string
        }
        ComputedFields: never
        Insert: {
          endpoint: string
          id?: boolean
          token: string
        }
        Update: {
          endpoint?: string
          id?: boolean
          token?: string
        }
        Relationships: []
      }
      content_update_dispatch: {
        Row: {
          endpoint: string
          id: boolean
          token: string
        }
        ComputedFields: never
        Insert: {
          endpoint: string
          id?: boolean
          token?: string
        }
        Update: {
          endpoint?: string
          id?: boolean
          token?: string
        }
        Relationships: []
      }
      content_update_progress: {
        Row: {
          last_error: string | null
          last_success: string | null
          lease_until: string | null
          next_attempt: string
          production_id: string
          production_type: string
          snapshot: Json | null
        }
        ComputedFields: never
        Insert: {
          last_error?: string | null
          last_success?: string | null
          lease_until?: string | null
          next_attempt?: string
          production_id: string
          production_type: string
          snapshot?: Json | null
        }
        Update: {
          last_error?: string | null
          last_success?: string | null
          lease_until?: string | null
          next_attempt?: string
          production_id?: string
          production_type?: string
          snapshot?: Json | null
        }
        Relationships: []
      }
      curated_drawer_follows: {
        Row: {
          created_at: string
          drawer_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drawer_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          drawer_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "curated_drawer_follows_drawer_id_fkey"
            columns: ["drawer_id"]
            isOneToOne: false
            referencedRelation: "curated_drawers"
            referencedColumns: ["id"]
          },
        ]
      }
      curated_drawer_items: {
        Row: {
          created_at: string
          drawer_id: string
          id: string
          media_type: string
          position: number
          poster_url: string | null
          title: string
          tmdb_id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drawer_id: string
          id?: string
          media_type: string
          position?: number
          poster_url?: string | null
          title: string
          tmdb_id: number
        }
        Update: {
          created_at?: string
          drawer_id?: string
          id?: string
          media_type?: string
          position?: number
          poster_url?: string | null
          title?: string
          tmdb_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "curated_drawer_items_drawer_id_fkey"
            columns: ["drawer_id"]
            isOneToOne: false
            referencedRelation: "curated_drawers"
            referencedColumns: ["id"]
          },
        ]
      }
      curated_drawers: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_published: boolean
          name: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      drawer_follows: {
        Row: {
          created_at: string
          drawer_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drawer_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          drawer_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "drawer_follows_drawer_id_fkey"
            columns: ["drawer_id"]
            isOneToOne: false
            referencedRelation: "user_custom_drawers"
            referencedColumns: ["id"]
          },
        ]
      }
      drawer_likes: {
        Row: {
          created_at: string
          drawer_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drawer_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          drawer_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "drawer_likes_drawer_id_fkey"
            columns: ["drawer_id"]
            isOneToOne: false
            referencedRelation: "user_custom_drawers"
            referencedColumns: ["id"]
          },
        ]
      }
      episode_ratings: {
        Row: {
          created_at: string
          episode_number: number | null
          id: string
          rating: number
          season_number: number | null
          tmdb_tv_id: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          episode_number?: number | null
          id?: string
          rating: number
          season_number?: number | null
          tmdb_tv_id: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          episode_number?: number | null
          id?: string
          rating?: number
          season_number?: number | null
          tmdb_tv_id?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      episode_transcripts: {
        Row: {
          audio_url: string
          created_at: string
          id: string
          partial: boolean
          source_title: string | null
          transcript: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_url: string
          created_at?: string
          id?: string
          partial?: boolean
          source_title?: string | null
          transcript: string
          updated_at?: string
        }
        Update: {
          audio_url?: string
          created_at?: string
          id?: string
          partial?: boolean
          source_title?: string | null
          transcript?: string
          updated_at?: string
        }
        Relationships: []
      }
      feature_events: {
        Row: {
          created_at: string
          feature: string
          id: string
          metadata: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feature: string
          id?: string
          metadata?: Json | null
          user_id: string
        }
        Update: {
          created_at?: string
          feature?: string
          id?: string
          metadata?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      import_jobs: {
        Row: {
          created_at: string
          error: string | null
          id: string
          progress: number
          result: Json | null
          source_provider: string | null
          source_title: string | null
          source_url: string | null
          stage: string | null
          status: string
          total: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          progress?: number
          result?: Json | null
          source_provider?: string | null
          source_title?: string | null
          source_url?: string | null
          stage?: string | null
          status?: string
          total?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          progress?: number
          result?: Json | null
          source_provider?: string | null
          source_title?: string | null
          source_url?: string | null
          stage?: string | null
          status?: string
          total?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      import_usage: {
        Row: {
          created_at: string
          id: string
          kind: string
          source_url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          source_url?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          source_url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      login_attempts: {
        Row: {
          created_at: string
          id: number
          key_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          key_hash: string
        }
        Update: {
          created_at?: string
          id?: number
          key_hash?: string
        }
        Relationships: []
      }
      marketing_campaigns: {
        Row: {
          channel: string
          clicks: number | null
          created_at: string
          created_by: string
          end_date: string | null
          id: string
          impressions: number | null
          name: string
          notes: string | null
          objective: string
          reach: number | null
          result_metric: string
          results: number | null
          revenue: number | null
          spend: number | null
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          clicks?: number | null
          created_at?: string
          created_by: string
          end_date?: string | null
          id?: string
          impressions?: number | null
          name: string
          notes?: string | null
          objective: string
          reach?: number | null
          result_metric: string
          results?: number | null
          revenue?: number | null
          spend?: number | null
          start_date: string
          updated_at?: string
        }
        Update: {
          channel?: string
          clicks?: number | null
          created_at?: string
          created_by?: string
          end_date?: string | null
          id?: string
          impressions?: number | null
          name?: string
          notes?: string | null
          objective?: string
          reach?: number | null
          result_metric?: string
          results?: number | null
          revenue?: number | null
          spend?: number | null
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_observations: {
        Row: {
          channel: string
          conversions: number
          created_at: string
          created_by: string
          id: string
          revenue: number
          spend: number
          updated_at: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          conversions?: number
          created_at?: string
          created_by: string
          id?: string
          revenue?: number
          spend?: number
          updated_at?: string
          week_start: string
        }
        Update: {
          channel?: string
          conversions?: number
          created_at?: string
          created_by?: string
          id?: string
          revenue?: number
          spend?: number
          updated_at?: string
          week_start?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          activity_comments: boolean
          activity_likes: boolean
          created_at: string
          event_updates: boolean
          followed_updates: boolean
          friendship_updates: boolean
          id: string
          new_episodes: boolean
          new_seasons: boolean
          purchase_arrival: boolean
          recommendations: boolean
          rental_arrival: boolean
          streaming_arrivals: boolean
          streaming_changes: boolean
          upcoming_content: boolean
          updated_at: string
          user_id: string
          watched_availability: boolean
        }
        ComputedFields: never
        Insert: {
          activity_comments?: boolean
          activity_likes?: boolean
          created_at?: string
          event_updates?: boolean
          followed_updates?: boolean
          friendship_updates?: boolean
          id?: string
          new_episodes?: boolean
          new_seasons?: boolean
          purchase_arrival?: boolean
          recommendations?: boolean
          rental_arrival?: boolean
          streaming_arrivals?: boolean
          streaming_changes?: boolean
          upcoming_content?: boolean
          updated_at?: string
          user_id: string
          watched_availability?: boolean
        }
        Update: {
          activity_comments?: boolean
          activity_likes?: boolean
          created_at?: string
          event_updates?: boolean
          followed_updates?: boolean
          friendship_updates?: boolean
          id?: string
          new_episodes?: boolean
          new_seasons?: boolean
          purchase_arrival?: boolean
          recommendations?: boolean
          rental_arrival?: boolean
          streaming_arrivals?: boolean
          streaming_changes?: boolean
          upcoming_content?: boolean
          updated_at?: string
          user_id?: string
          watched_availability?: boolean
        }
        Relationships: []
      }
      notifications: {
        Row: {
          context: NonNullable<Json>
          created_at: string
          event_id: string | null
          event_key: string | null
          id: string
          is_read: boolean
          message: string | null
          related_content_id: string | null
          related_user_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          context?: NonNullable<Json>
          created_at?: string
          event_id?: string | null
          event_key?: string | null
          id?: string
          is_read?: boolean
          message?: string | null
          related_content_id?: string | null
          related_user_id?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          context?: NonNullable<Json>
          created_at?: string
          event_id?: string | null
          event_key?: string | null
          id?: string
          is_read?: boolean
          message?: string | null
          related_content_id?: string | null
          related_user_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      oscar_ballots: {
        Row: {
          completed_at: string | null
          created_at: string
          edition_id: string
          id: string
          is_public: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          edition_id: string
          id?: string
          is_public?: boolean
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          edition_id?: string
          id?: string
          is_public?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oscar_ballots_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "oscar_editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oscar_ballots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oscar_categories: {
        Row: {
          created_at: string
          edition_id: string
          id: string
          is_major: boolean
          name: string
          nominee_type: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edition_id: string
          id?: string
          is_major?: boolean
          name: string
          nominee_type?: string
          sort_order: number
        }
        Update: {
          created_at?: string
          edition_id?: string
          id?: string
          is_major?: boolean
          name?: string
          nominee_type?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "oscar_categories_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "oscar_editions"
            referencedColumns: ["id"]
          },
        ]
      }
      oscar_editions: {
        Row: {
          ceremony_date: string | null
          created_at: string
          id: string
          locks_at: string | null
          mode: string
          status: string
          year: number
        }
        ComputedFields: never
        Insert: {
          ceremony_date?: string | null
          created_at?: string
          id?: string
          locks_at?: string | null
          mode?: string
          status?: string
          year: number
        }
        Update: {
          ceremony_date?: string | null
          created_at?: string
          id?: string
          locks_at?: string | null
          mode?: string
          status?: string
          year?: number
        }
        Relationships: []
      }
      oscar_nominees: {
        Row: {
          category_id: string
          created_at: string
          id: string
          image_url: string | null
          is_winner: boolean
          person_name: string | null
          title: string | null
          tmdb_id: number | null
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_winner?: boolean
          person_name?: string | null
          title?: string | null
          tmdb_id?: number | null
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_winner?: boolean
          person_name?: string | null
          title?: string | null
          tmdb_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "oscar_nominees_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "oscar_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      oscar_picks: {
        Row: {
          ballot_id: string
          category_id: string
          free_pick: Json | null
          id: string
          should_win_nominee_id: string | null
          snub: Json | null
          updated_at: string
          will_win_nominee_id: string | null
        }
        ComputedFields: never
        Insert: {
          ballot_id: string
          category_id: string
          free_pick?: Json | null
          id?: string
          should_win_nominee_id?: string | null
          snub?: Json | null
          updated_at?: string
          will_win_nominee_id?: string | null
        }
        Update: {
          ballot_id?: string
          category_id?: string
          free_pick?: Json | null
          id?: string
          should_win_nominee_id?: string | null
          snub?: Json | null
          updated_at?: string
          will_win_nominee_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oscar_picks_ballot_id_fkey"
            columns: ["ballot_id"]
            isOneToOne: false
            referencedRelation: "oscar_ballots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oscar_picks_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "oscar_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oscar_picks_should_win_nominee_id_fkey"
            columns: ["should_win_nominee_id"]
            isOneToOne: false
            referencedRelation: "oscar_nominees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oscar_picks_will_win_nominee_id_fkey"
            columns: ["will_win_nominee_id"]
            isOneToOne: false
            referencedRelation: "oscar_nominees"
            referencedColumns: ["id"]
          },
        ]
      }
      premium_grants: {
        Row: {
          created_at: string
          expires_at: string | null
          granted_by: string
          id: string
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          granted_by: string
          id?: string
          reason?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          granted_by?: string
          id?: string
          reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_grants_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "premium_grants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_selected_at: string | null
          avatar_url: string | null
          created_at: string
          handle: string | null
          id: string
          is_public: boolean
          onboarded_at: string | null
          theme_preference: string | null
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_selected_at?: string | null
          avatar_url?: string | null
          created_at?: string
          handle?: string | null
          id: string
          is_public?: boolean
          onboarded_at?: string | null
          theme_preference?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_selected_at?: string | null
          avatar_url?: string | null
          created_at?: string
          handle?: string | null
          id?: string
          is_public?: boolean
          onboarded_at?: string | null
          theme_preference?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      recommendations: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          is_read: boolean
          production_data: NonNullable<Json>
          production_id: string
          production_type: string
          receiver_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          production_data: NonNullable<Json>
          production_id: string
          production_type: string
          receiver_id: string
          sender_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          production_data?: NonNullable<Json>
          production_id?: string
          production_type?: string
          receiver_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      shared_drawer_members: {
        Row: {
          created_at: string
          drawer_id: string
          id: string
          invited_by: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drawer_id: string
          id?: string
          invited_by: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          drawer_id?: string
          id?: string
          invited_by?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_drawer_members_drawer_id_fkey"
            columns: ["drawer_id"]
            isOneToOne: false
            referencedRelation: "user_custom_drawers"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          first_paid_at: string | null
          id: string
          management_lease_until: string | null
          management_token: string | null
          payment_invoice_url: string | null
          payment_method: string
          plan: string
          provider: string
          provider_authorization_id: string | null
          provider_customer_id: string | null
          provider_payment_id: string | null
          provider_subscription_id: string | null
          reactivation_pix_expires_at: string | null
          reactivation_pix_image: string | null
          reactivation_pix_payload: string | null
          refund_requested_at: string | null
          renewal_emailed_at: string | null
          renewal_invoice_url: string | null
          renewal_notified_at: string | null
          renewal_payment_id: string | null
          renewal_period_end: string | null
          renewal_pix_expires_at: string | null
          renewal_pix_image: string | null
          renewal_pix_payload: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          first_paid_at?: string | null
          id?: string
          management_lease_until?: string | null
          management_token?: string | null
          payment_invoice_url?: string | null
          payment_method: string
          plan: string
          provider?: string
          provider_authorization_id?: string | null
          provider_customer_id?: string | null
          provider_payment_id?: string | null
          provider_subscription_id?: string | null
          reactivation_pix_expires_at?: string | null
          reactivation_pix_image?: string | null
          reactivation_pix_payload?: string | null
          refund_requested_at?: string | null
          renewal_emailed_at?: string | null
          renewal_invoice_url?: string | null
          renewal_notified_at?: string | null
          renewal_payment_id?: string | null
          renewal_period_end?: string | null
          renewal_pix_expires_at?: string | null
          renewal_pix_image?: string | null
          renewal_pix_payload?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          first_paid_at?: string | null
          id?: string
          management_lease_until?: string | null
          management_token?: string | null
          payment_invoice_url?: string | null
          payment_method?: string
          plan?: string
          provider?: string
          provider_authorization_id?: string | null
          provider_customer_id?: string | null
          provider_payment_id?: string | null
          provider_subscription_id?: string | null
          reactivation_pix_expires_at?: string | null
          reactivation_pix_image?: string | null
          reactivation_pix_payload?: string | null
          refund_requested_at?: string | null
          renewal_emailed_at?: string | null
          renewal_invoice_url?: string | null
          renewal_notified_at?: string | null
          renewal_payment_id?: string | null
          renewal_period_end?: string | null
          renewal_pix_expires_at?: string | null
          renewal_pix_image?: string | null
          renewal_pix_payload?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      title_awards: {
        Row: {
          award_details: NonNullable<Json>
          created_at: string
          emmy_nominations: number
          emmy_wins: number
          fetched_at: string
          globe_nominations: number
          globe_wins: number
          has_awards: boolean
          id: string
          imdb_id: string | null
          media_type: string
          oscar_nominations: number
          oscar_wins: number
          raw_text: string | null
          tmdb_id: number
          total_nominations: number
          total_wins: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          award_details?: NonNullable<Json>
          created_at?: string
          emmy_nominations?: number
          emmy_wins?: number
          fetched_at?: string
          globe_nominations?: number
          globe_wins?: number
          has_awards?: boolean
          id?: string
          imdb_id?: string | null
          media_type: string
          oscar_nominations?: number
          oscar_wins?: number
          raw_text?: string | null
          tmdb_id: number
          total_nominations?: number
          total_wins?: number
          updated_at?: string
        }
        Update: {
          award_details?: NonNullable<Json>
          created_at?: string
          emmy_nominations?: number
          emmy_wins?: number
          fetched_at?: string
          globe_nominations?: number
          globe_wins?: number
          has_awards?: boolean
          id?: string
          imdb_id?: string | null
          media_type?: string
          oscar_nominations?: number
          oscar_wins?: number
          raw_text?: string | null
          tmdb_id?: number
          total_nominations?: number
          total_wins?: number
          updated_at?: string
        }
        Relationships: []
      }
      title_provider_snapshot: {
        Row: {
          checked_at: string | null
          last_error: string | null
          lease_token: string | null
          lease_until: string | null
          media_type: string
          next_attempt: string
          providers: Json | null
          tmdb_id: number
          watch_providers: Json | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string | null
          last_error?: string | null
          lease_token?: string | null
          lease_until?: string | null
          media_type: string
          next_attempt?: string
          providers?: Json | null
          tmdb_id: number
          watch_providers?: Json | null
        }
        Update: {
          checked_at?: string | null
          last_error?: string | null
          lease_token?: string | null
          lease_until?: string | null
          media_type?: string
          next_attempt?: string
          providers?: Json | null
          tmdb_id?: number
          watch_providers?: Json | null
        }
        Relationships: []
      }
      user_attribution: {
        Row: {
          created_at: string
          first_seen_at: string | null
          landing_path: string | null
          referrer: string | null
          user_id: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_seen_at?: string | null
          landing_path?: string | null
          referrer?: string | null
          user_id: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          created_at?: string
          first_seen_at?: string | null
          landing_path?: string | null
          referrer?: string | null
          user_id?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_attribution_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      user_custom_drawers: {
        Row: {
          created_at: string
          hidden_from_explore: boolean
          icon: string
          id: string
          name: string
          public_slug: string
          shared_permission: string
          source_curated_drawer_id: string | null
          user_id: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hidden_from_explore?: boolean
          icon?: string
          id?: string
          name: string
          public_slug?: string
          shared_permission?: string
          source_curated_drawer_id?: string | null
          user_id: string
          visibility?: string
        }
        Update: {
          created_at?: string
          hidden_from_explore?: boolean
          icon?: string
          id?: string
          name?: string
          public_slug?: string
          shared_permission?: string
          source_curated_drawer_id?: string | null
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_custom_drawers_source_curated_drawer_id_fkey"
            columns: ["source_curated_drawer_id"]
            isOneToOne: false
            referencedRelation: "curated_drawers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_drawer_assignments: {
        Row: {
          comment: string | null
          created_at: string
          drawer_id: string
          id: string
          position: number | null
          production_data: NonNullable<Json>
          production_id: string
          production_type: string
          rating: number | null
          rewatch_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          drawer_id: string
          id?: string
          position?: number | null
          production_data: NonNullable<Json>
          production_id: string
          production_type: string
          rating?: number | null
          rewatch_count?: number
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          drawer_id?: string
          id?: string
          position?: number | null
          production_data?: NonNullable<Json>
          production_id?: string
          production_type?: string
          rating?: number | null
          rewatch_count?: number
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_streaming_services: {
        Row: {
          provider_id: number
          provider_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          provider_id: number
          provider_name: string
          user_id: string
        }
        Update: {
          provider_id?: number
          provider_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_streaming_services_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      watched_episodes: {
        Row: {
          episode_number: number
          id: string
          season_number: number
          tmdb_tv_id: number
          user_id: string
          watched_at: string
        }
        ComputedFields: never
        Insert: {
          episode_number: number
          id?: string
          season_number: number
          tmdb_tv_id: number
          user_id: string
          watched_at?: string
        }
        Update: {
          episode_number?: number
          id?: string
          season_number?: number
          tmdb_tv_id?: number
          user_id?: string
          watched_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_attribution_list: {
        Args: { _from: string; _to: string }
        Returns: {
          handle: string
          landing_path: string
          signed_up_at: string
          user_id: string
          username: string
          utm_campaign: string
          utm_content: string
          utm_medium: string
          utm_source: string
        }[]
      }
      admin_billing_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_campaign_delete: { Args: { _id: string }; Returns: undefined }
      admin_campaign_list: {
        Args: { _from: string; _to: string }
        Returns: {
          channel: string
          clicks: number | null
          created_at: string
          created_by: string
          end_date: string | null
          id: string
          impressions: number | null
          name: string
          notes: string | null
          objective: string
          reach: number | null
          result_metric: string
          results: number | null
          revenue: number | null
          spend: number | null
          start_date: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "marketing_campaigns"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_campaign_save: {
        Args: {
          _channel: string
          _clicks: number
          _end: string
          _id: string
          _impressions: number
          _metric: string
          _name: string
          _notes: string
          _objective: string
          _reach: number
          _results: number
          _revenue: number
          _spend: number
          _start: string
        }
        Returns: string
      }
      admin_delete_comment: {
        Args: { _comment_id: string }
        Returns: undefined
      }
      admin_grant_premium: {
        Args: { _duration: string; _reason: string; _user_id: string }
        Returns: string
      }
      admin_marketing_delete: { Args: { _id: string }; Returns: undefined }
      admin_marketing_list: {
        Args: { _from: string; _to: string }
        Returns: {
          channel: string
          conversions: number
          created_at: string
          created_by: string
          id: string
          revenue: number
          spend: number
          updated_at: string
          week_start: string
        }[]
        SetofOptions: {
          from: "*"
          to: "marketing_observations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_marketing_save: {
        Args: {
          _channel: string
          _conversions: number
          _revenue: number
          _spend: number
          _week: string
        }
        Returns: string
      }
      admin_recent_comments: { Args: { _limit?: number }; Returns: Json }
      admin_revoke_premium: {
        Args: { _reason?: string; _user_id: string }
        Returns: number
      }
      admin_send_notice: {
        Args: { _message: string; _title: string; _user_ids?: string[] }
        Returns: number
      }
      admin_set_block: {
        Args: { _blocked: boolean; _reason?: string; _user_id: string }
        Returns: undefined
      }
      admin_set_drawer_hidden: {
        Args: { _drawer_id: string; _hidden: boolean }
        Returns: undefined
      }
      admin_subscription_list: {
        Args: { _limit?: number; _query?: string }
        Returns: {
          avatar_url: string
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string
          current_period_start: string
          first_paid_at: string
          handle: string
          id: string
          payment_method: string
          plan: string
          status: string
          updated_at: string
          user_id: string
          username: string
        }[]
      }
      admin_usage_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_user_activity: {
        Args: { _days?: number; _user_id: string }
        Returns: Json
      }
      admin_user_list: {
        Args: { _limit?: number; _query?: string }
        Returns: {
          avatar_url: string
          created_at: string
          episodes: number
          handle: string
          id: string
          imports: number
          last_activity: string
          onboarded: boolean
          ratings: number
          titles: number
          username: string
        }[]
      }
      admin_user_profile: { Args: { _user_id: string }; Returns: Json }
      block_user: { Args: { _user: string }; Returns: undefined }
      can_use_drawer_id: { Args: { _drawer_id: string }; Returns: boolean }
      can_view_custom_drawer: {
        Args: { _drawer_id: string; _viewer: string }
        Returns: boolean
      }
      check_signup_availability: {
        Args: { _email?: string; _handle?: string; _username?: string }
        Returns: Json
      }
      claim_billing_operation: {
        Args: { _id: string; _token: string }
        Returns: boolean
      }
      claim_content_update_batch: {
        Args: { _limit?: number }
        Returns: {
          production_id: string
          production_type: string
        }[]
      }
      claim_streaming_arrivals: {
        Args: { _limit?: number }
        Returns: {
          checked_at: string | null
          last_error: string | null
          lease_token: string | null
          lease_until: string | null
          media_type: string
          next_attempt: string
          providers: Json | null
          tmdb_id: number
          watch_providers: Json | null
        }[]
        SetofOptions: {
          from: "*"
          to: "title_provider_snapshot"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_streaming_arrivals: {
        Args: {
          _lease_token: string
          _media_type: string
          _providers: Json
          _tmdb_id: number
        }
        Returns: number
      }
      consume_login_attempt: {
        Args: { _key_hash: string; _max: number; _window_seconds: number }
        Returns: boolean
      }
      copy_curated_drawer: { Args: { _drawer_id: string }; Returns: string }
      custom_drawer_visibility: {
        Args: { _drawer_id: string }
        Returns: string
      }
      delete_user_personal_data: {
        Args: { _user_id: string }
        Returns: undefined
      }
      dispatch_billing_reconcile: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dispatch_content_update: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      explore_public_drawers: {
        Args: { _limit?: number; _sort?: string }
        Returns: Json
      }
      get_drawer_page: { Args: { _slug: string }; Returns: Json }
      get_email_by_handle: { Args: { _handle: string }; Returns: string }
      get_pending_friend_profiles: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          handle: string
          id: string
          username: string
        }[]
      }
      get_user_stats: { Args: { _year?: number }; Returns: Json }
      get_users_premium_status: {
        Args: { _user_ids: string[] }
        Returns: {
          is_premium: boolean
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_activity_participant: {
        Args: { _activity_id: string; _viewer_id: string }
        Returns: boolean
      }
      is_blocked_between: { Args: { _a: string; _b: string }; Returns: boolean }
      is_email_allowed: { Args: { _email: string }; Returns: boolean }
      is_premium: { Args: { _user_id: string }; Returns: boolean }
      is_profile_visible_to_viewer: {
        Args: { _profile_id: string }
        Returns: boolean
      }
      my_block_status: { Args: Record<PropertyKey, never>; Returns: Json }
      my_blocked_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          blocked_at: string
          handle: string
          id: string
          username: string
        }[]
      }
      my_followed_drawers: { Args: Record<PropertyKey, never>; Returns: Json }
      notification_pending_items: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      oscar_ballot_score: {
        Args: { _ballot_id: string }
        Returns: {
          major_points: number
          points: number
        }[]
      }
      oscar_edition_editable: {
        Args: { _edition_id: string }
        Returns: boolean
      }
      oscar_edition_visible: { Args: { _edition_id: string }; Returns: boolean }
      oscar_friends_board: { Args: { _edition_id: string }; Returns: Json }
      oscar_pick_editable: {
        Args: { _ballot_id: string; _category_id: string }
        Returns: boolean
      }
      oscar_pick_is_hit: {
        Args: { _category_id: string; _nominee_id: string; _pick: Json }
        Returns: boolean
      }
      quick_add_to_watch: {
        Args: {
          _candidate_ids: string[]
          _production_data: Json
          _production_id: string
          _production_type: string
        }
        Returns: undefined
      }
      record_signup_attribution: { Args: { _data: Json }; Returns: boolean }
      release_billing_operation: {
        Args: { _id: string; _token: string }
        Returns: undefined
      }
      reorder_user_drawer: {
        Args: { _drawer_id: string; _production_ids: string[] }
        Returns: undefined
      }
      reserve_import_usage: {
        Args: {
          _enforce?: boolean
          _kind: string
          _source_url?: string
          _user_id: string
        }
        Returns: Json
      }
      reset_login_attempts: { Args: { _key_hash: string }; Returns: undefined }
      search_profiles_by_handle: {
        Args: { _query: string }
        Returns: {
          avatar_url: string
          handle: string
          id: string
          username: string
        }[]
      }
      streaming_alerts_eligible: {
        Args: { _user_id: string }
        Returns: boolean
      }
      streaming_title_id: { Args: { _id: string }; Returns: number }
      suggest_handle_from_username: {
        Args: { _username: string }
        Returns: string
      }
      unblock_user: { Args: { _user: string }; Returns: undefined }
      verify_billing_reconcile_token: {
        Args: { _token: string }
        Returns: boolean
      }
      verify_content_update_token: {
        Args: { _token: string }
        Returns: boolean
      }
      write_event_notification: {
        Args: {
          _actor: string
          _content: string
          _context: Json
          _event: string
          _key: string
          _message: string
          _recipient: string
          _title: string
          _type: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const

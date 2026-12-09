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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          campaign_id: string | null
          created_at: string
          diff: NonNullable<Json>
          entity_id: string | null
          entity_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          campaign_id?: string | null
          created_at?: string
          diff?: NonNullable<Json>
          entity_id?: string | null
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          campaign_id?: string | null
          created_at?: string
          diff?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_campaign_fk"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_admins: {
        Row: {
          assigned_by: string | null
          campaign_id: string
          created_at: string
          id: string
          permissions: NonNullable<Json>
          role: Database["public"]["Enums"]["campaign_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          campaign_id: string
          created_at?: string
          id?: string
          permissions?: NonNullable<Json>
          role: Database["public"]["Enums"]["campaign_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          campaign_id?: string
          created_at?: string
          id?: string
          permissions?: NonNullable<Json>
          role?: Database["public"]["Enums"]["campaign_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_admins_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_admins_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_admins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_participants: {
        Row: {
          accepted_terms_at: string
          campaign_id: string
          created_at: string
          disqualified_at: string | null
          disqualified_by: string | null
          disqualified_reason: string | null
          id: string
          joined_at: string
          participant_id: string
          status: Database["public"]["Enums"]["participation_status"]
          updated_at: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_terms_at: string
          campaign_id: string
          created_at?: string
          disqualified_at?: string | null
          disqualified_by?: string | null
          disqualified_reason?: string | null
          id?: string
          joined_at?: string
          participant_id: string
          status?: Database["public"]["Enums"]["participation_status"]
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          accepted_terms_at?: string
          campaign_id?: string
          created_at?: string
          disqualified_at?: string | null
          disqualified_by?: string | null
          disqualified_reason?: string | null
          id?: string
          joined_at?: string
          participant_id?: string
          status?: Database["public"]["Enums"]["participation_status"]
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_participants_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_participants_disqualified_by_fkey"
            columns: ["disqualified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_participants_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_settings: {
        Row: {
          campaign_id: string
          created_at: string
          default_allowed_media: Database["public"]["Enums"]["media_kind"][]
          default_max_file_size_mb: number
          default_max_images: number
          default_max_video_seconds: number
          default_max_videos: number
          ip_votes_per_hour: number
          ip_votes_per_participant_week: number
          participants_can_vote: boolean
          public_vote_totals: boolean
          rules_locked_at: string | null
          updated_at: string
          voter_verification: string
          voting_rules: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          default_allowed_media?: Database["public"]["Enums"]["media_kind"][]
          default_max_file_size_mb?: number
          default_max_images?: number
          default_max_video_seconds?: number
          default_max_videos?: number
          ip_votes_per_hour?: number
          ip_votes_per_participant_week?: number
          participants_can_vote?: boolean
          public_vote_totals?: boolean
          rules_locked_at?: string | null
          updated_at?: string
          voter_verification?: string
          voting_rules?: NonNullable<Json>
        }
        Update: {
          campaign_id?: string
          created_at?: string
          default_allowed_media?: Database["public"]["Enums"]["media_kind"][]
          default_max_file_size_mb?: number
          default_max_images?: number
          default_max_video_seconds?: number
          default_max_videos?: number
          ip_votes_per_hour?: number
          ip_votes_per_participant_week?: number
          participants_can_vote?: boolean
          public_vote_totals?: boolean
          rules_locked_at?: string | null
          updated_at?: string
          voter_verification?: string
          voting_rules?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "campaign_settings_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_weeks: {
        Row: {
          allowed_media: Database["public"]["Enums"]["media_kind"][]
          campaign_id: string
          created_at: string
          id: string
          max_file_size_mb: number
          max_images: number
          max_video_seconds: number
          max_videos: number
          published_at: string | null
          status: Database["public"]["Enums"]["week_status"]
          submission_deadline: string
          submission_opens_at: string
          theme_description: string | null
          theme_image_path: string | null
          theme_instructions: string | null
          theme_title: string
          updated_at: string
          voting_closes_at: string
          voting_opens_at: string
          week_end: string
          week_number: number
          week_start: string
        }
        ComputedFields: never
        Insert: {
          allowed_media: Database["public"]["Enums"]["media_kind"][]
          campaign_id: string
          created_at?: string
          id?: string
          max_file_size_mb: number
          max_images: number
          max_video_seconds?: number
          max_videos: number
          published_at?: string | null
          status?: Database["public"]["Enums"]["week_status"]
          submission_deadline: string
          submission_opens_at: string
          theme_description?: string | null
          theme_image_path?: string | null
          theme_instructions?: string | null
          theme_title: string
          updated_at?: string
          voting_closes_at: string
          voting_opens_at: string
          week_end: string
          week_number: number
          week_start: string
        }
        Update: {
          allowed_media?: Database["public"]["Enums"]["media_kind"][]
          campaign_id?: string
          created_at?: string
          id?: string
          max_file_size_mb?: number
          max_images?: number
          max_video_seconds?: number
          max_videos?: number
          published_at?: string | null
          status?: Database["public"]["Enums"]["week_status"]
          submission_deadline?: string
          submission_opens_at?: string
          theme_description?: string | null
          theme_image_path?: string | null
          theme_instructions?: string | null
          theme_title?: string
          updated_at?: string
          voting_closes_at?: string
          voting_opens_at?: string
          week_end?: string
          week_number?: number
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_weeks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          banner_path: string | null
          cancelled_reason: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          description: string
          duration_weeks: number
          end_date: string
          id: string
          objective: string | null
          paused_from_status:
            | Database["public"]["Enums"]["campaign_status"]
            | null
          published_at: string | null
          registration_closes_at: string
          registration_opens_at: string
          slug: string
          start_date: string
          status: Database["public"]["Enums"]["campaign_status"]
          terms: string
          thumbnail_path: string | null
          timezone: string
          title: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banner_path?: string | null
          cancelled_reason?: string | null
          created_at?: string
          created_by: string
          deleted_at?: string | null
          description?: string
          duration_weeks: number
          end_date: string
          id?: string
          objective?: string | null
          paused_from_status?:
            | Database["public"]["Enums"]["campaign_status"]
            | null
          published_at?: string | null
          registration_closes_at: string
          registration_opens_at: string
          slug: string
          start_date: string
          status?: Database["public"]["Enums"]["campaign_status"]
          terms?: string
          thumbnail_path?: string | null
          timezone?: string
          title: string
          topic: string
          updated_at?: string
        }
        Update: {
          banner_path?: string | null
          cancelled_reason?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          description?: string
          duration_weeks?: number
          end_date?: string
          id?: string
          objective?: string | null
          paused_from_status?:
            | Database["public"]["Enums"]["campaign_status"]
            | null
          published_at?: string | null
          registration_closes_at?: string
          registration_opens_at?: string
          slug?: string
          start_date?: string
          status?: Database["public"]["Enums"]["campaign_status"]
          terms?: string
          thumbnail_path?: string | null
          timezone?: string
          title?: string
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leaderboard_snapshots: {
        Row: {
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id: string | null
          id: string
          rank_position: number
          taken_at: string
          votes: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id?: string | null
          id?: string
          rank_position: number
          taken_at?: string
          votes: number
        }
        Update: {
          campaign_id?: string
          campaign_participant_id?: string
          campaign_week_id?: string | null
          id?: string
          rank_position?: number
          taken_at?: string
          votes?: number
        }
        Relationships: [
          {
            foreignKeyName: "leaderboard_snapshots_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leaderboard_snapshots_campaign_participant_id_fkey"
            columns: ["campaign_participant_id"]
            isOneToOne: false
            referencedRelation: "campaign_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leaderboard_snapshots_campaign_week_id_fkey"
            columns: ["campaign_week_id"]
            isOneToOne: false
            referencedRelation: "campaign_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      media_exports: {
        Row: {
          attempts: number
          campaign_id: string
          campaign_week_id: string | null
          completed_at: string | null
          created_at: string
          error: string | null
          expires_at: string | null
          file_count: number
          id: string
          include_statuses: Database["public"]["Enums"]["submission_status"][]
          lease_until: string | null
          media_ids: string[] | null
          parts: NonNullable<Json>
          requested_by: string
          scope: string
          started_at: string | null
          status: Database["public"]["Enums"]["export_status"]
          total_bytes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          campaign_id: string
          campaign_week_id?: string | null
          completed_at?: string | null
          created_at?: string
          error?: string | null
          expires_at?: string | null
          file_count?: number
          id?: string
          include_statuses?: Database["public"]["Enums"]["submission_status"][]
          lease_until?: string | null
          media_ids?: string[] | null
          parts?: NonNullable<Json>
          requested_by: string
          scope: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["export_status"]
          total_bytes?: number
          updated_at?: string
        }
        Update: {
          attempts?: number
          campaign_id?: string
          campaign_week_id?: string | null
          completed_at?: string | null
          created_at?: string
          error?: string | null
          expires_at?: string | null
          file_count?: number
          id?: string
          include_statuses?: Database["public"]["Enums"]["submission_status"][]
          lease_until?: string | null
          media_ids?: string[] | null
          parts?: NonNullable<Json>
          requested_by?: string
          scope?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["export_status"]
          total_bytes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_exports_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_exports_campaign_week_id_fkey"
            columns: ["campaign_week_id"]
            isOneToOne: false
            referencedRelation: "campaign_weeks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_exports_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_logs: {
        Row: {
          actor_id: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["submission_status"] | null
          id: string
          reason: string | null
          submission_id: string
          to_status: Database["public"]["Enums"]["submission_status"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["submission_status"] | null
          id?: string
          reason?: string | null
          submission_id: string
          to_status: Database["public"]["Enums"]["submission_status"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["submission_status"] | null
          id?: string
          reason?: string | null
          submission_id?: string
          to_status?: Database["public"]["Enums"]["submission_status"]
        }
        Relationships: [
          {
            foreignKeyName: "moderation_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_logs_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_deliveries: {
        Row: {
          attempts: number
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at: string
          id: string
          last_error: string | null
          notification_id: string
          sent_at: string | null
          status: Database["public"]["Enums"]["delivery_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          id?: string
          last_error?: string | null
          notification_id: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["delivery_status"]
          updated_at?: string
        }
        Update: {
          attempts?: number
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          id?: string
          last_error?: string | null
          notification_id?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["delivery_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at: string
          enabled: boolean
          id: string
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          enabled?: boolean
          id?: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          enabled?: boolean
          id?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          data: NonNullable<Json>
          id: string
          link: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      participant_week_tallies: {
        Row: {
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id: string
          updated_at: string
          valid_votes: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id: string
          updated_at?: string
          valid_votes?: number
        }
        Update: {
          campaign_id?: string
          campaign_participant_id?: string
          campaign_week_id?: string
          updated_at?: string
          valid_votes?: number
        }
        Relationships: [
          {
            foreignKeyName: "participant_week_tallies_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_week_tallies_campaign_participant_id_fkey"
            columns: ["campaign_participant_id"]
            isOneToOne: false
            referencedRelation: "campaign_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_week_tallies_campaign_week_id_fkey"
            columns: ["campaign_week_id"]
            isOneToOne: false
            referencedRelation: "campaign_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      participants: {
        Row: {
          created_at: string
          id: string
          participant_number: string
          registered_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          participant_number?: string
          registered_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          participant_number?: string
          registered_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          description: string | null
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          is_public?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          is_public?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "platform_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: Database["public"]["Enums"]["account_status"]
          avatar_path: string | null
          bio: string | null
          created_at: string
          deleted_at: string | null
          email: string
          email_verified_at: string | null
          full_name: string
          id: string
          last_seen_at: string | null
          phone: string | null
          suspended_at: string | null
          suspended_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: Database["public"]["Enums"]["account_status"]
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          deleted_at?: string | null
          email: string
          email_verified_at?: string | null
          full_name: string
          id: string
          last_seen_at?: string | null
          phone?: string | null
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Update: {
          account_status?: Database["public"]["Enums"]["account_status"]
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string
          email_verified_at?: string | null
          full_name?: string
          id?: string
          last_seen_at?: string | null
          phone?: string | null
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      rate_limit_hits: {
        Row: {
          bucket_key: string
          hits: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket_key: string
          hits?: number
          window_start: string
        }
        Update: {
          bucket_key?: string
          hits?: number
          window_start?: string
        }
        Relationships: []
      }
      scheduler_events: {
        Row: {
          created_at: string
          dedupe_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
        }
        Relationships: []
      }
      submission_exceptions: {
        Row: {
          campaign_participant_id: string
          campaign_week_id: string
          created_at: string
          expires_at: string
          granted_by: string | null
          id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          campaign_participant_id: string
          campaign_week_id: string
          created_at?: string
          expires_at: string
          granted_by?: string | null
          id?: string
          reason: string
        }
        Update: {
          campaign_participant_id?: string
          campaign_week_id?: string
          created_at?: string
          expires_at?: string
          granted_by?: string | null
          id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "submission_exceptions_campaign_participant_id_fkey"
            columns: ["campaign_participant_id"]
            isOneToOne: false
            referencedRelation: "campaign_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_exceptions_campaign_week_id_fkey"
            columns: ["campaign_week_id"]
            isOneToOne: false
            referencedRelation: "campaign_weeks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_exceptions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      submission_media: {
        Row: {
          alt_text: string | null
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id: string
          created_at: string
          duration_seconds: number | null
          height: number | null
          id: string
          kind: Database["public"]["Enums"]["media_kind"]
          mime_type: string
          original_filename: string
          size_bytes: number
          sort_order: number
          storage_path: string
          submission_id: string
          thumbnail_path: string | null
          updated_at: string
          uploaded_at: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id: string
          created_at?: string
          duration_seconds?: number | null
          height?: number | null
          id?: string
          kind: Database["public"]["Enums"]["media_kind"]
          mime_type: string
          original_filename: string
          size_bytes: number
          sort_order?: number
          storage_path: string
          submission_id: string
          thumbnail_path?: string | null
          updated_at?: string
          uploaded_at?: string
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          campaign_id?: string
          campaign_participant_id?: string
          campaign_week_id?: string
          created_at?: string
          duration_seconds?: number | null
          height?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["media_kind"]
          mime_type?: string
          original_filename?: string
          size_bytes?: number
          sort_order?: number
          storage_path?: string
          submission_id?: string
          thumbnail_path?: string | null
          updated_at?: string
          uploaded_at?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "submission_media_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_media_campaign_participant_id_fkey"
            columns: ["campaign_participant_id"]
            isOneToOne: false
            referencedRelation: "campaign_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_media_campaign_week_id_fkey"
            columns: ["campaign_week_id"]
            isOneToOne: false
            referencedRelation: "campaign_weeks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_media_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          approved_at: string | null
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id: string
          caption: string | null
          created_at: string
          deleted_at: string | null
          id: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["submission_status"]
          submitted_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id: string
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["submission_status"]
          submitted_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          campaign_id?: string
          campaign_participant_id?: string
          campaign_week_id?: string
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["submission_status"]
          submitted_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "submissions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_campaign_participant_id_fkey"
            columns: ["campaign_participant_id"]
            isOneToOne: false
            referencedRelation: "campaign_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_campaign_week_id_fkey"
            columns: ["campaign_week_id"]
            isOneToOne: false
            referencedRelation: "campaign_weeks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vote_audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          campaign_id: string | null
          created_at: string
          id: string
          ip_hash: string | null
          metadata: NonNullable<Json>
          reason_code: string
          submission_id: string | null
          vote_id: string | null
          voter_key: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          campaign_id?: string | null
          created_at?: string
          id?: string
          ip_hash?: string | null
          metadata?: NonNullable<Json>
          reason_code: string
          submission_id?: string | null
          vote_id?: string | null
          voter_key?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          campaign_id?: string | null
          created_at?: string
          id?: string
          ip_hash?: string | null
          metadata?: NonNullable<Json>
          reason_code?: string
          submission_id?: string | null
          vote_id?: string | null
          voter_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vote_audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vote_audit_logs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vote_audit_logs_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vote_audit_logs_vote_id_fkey"
            columns: ["vote_id"]
            isOneToOne: false
            referencedRelation: "votes"
            referencedColumns: ["id"]
          },
        ]
      }
      votes: {
        Row: {
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id: string
          created_at: string
          dedupe_key: string
          id: string
          invalidated_at: string | null
          invalidated_by: string | null
          invalidated_reason: string | null
          ip_hash: string | null
          ip_net_hash: string | null
          status: Database["public"]["Enums"]["vote_status"]
          submission_id: string
          suspicious_flags: string[]
          updated_at: string
          user_agent_hash: string | null
          voter_key: string
          voter_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          campaign_participant_id: string
          campaign_week_id: string
          created_at?: string
          dedupe_key: string
          id?: string
          invalidated_at?: string | null
          invalidated_by?: string | null
          invalidated_reason?: string | null
          ip_hash?: string | null
          ip_net_hash?: string | null
          status?: Database["public"]["Enums"]["vote_status"]
          submission_id: string
          suspicious_flags?: string[]
          updated_at?: string
          user_agent_hash?: string | null
          voter_key: string
          voter_user_id?: string | null
        }
        Update: {
          campaign_id?: string
          campaign_participant_id?: string
          campaign_week_id?: string
          created_at?: string
          dedupe_key?: string
          id?: string
          invalidated_at?: string | null
          invalidated_by?: string | null
          invalidated_reason?: string | null
          ip_hash?: string | null
          ip_net_hash?: string | null
          status?: Database["public"]["Enums"]["vote_status"]
          submission_id?: string
          suspicious_flags?: string[]
          updated_at?: string
          user_agent_hash?: string | null
          voter_key?: string
          voter_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "votes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votes_campaign_participant_id_fkey"
            columns: ["campaign_participant_id"]
            isOneToOne: false
            referencedRelation: "campaign_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votes_campaign_week_id_fkey"
            columns: ["campaign_week_id"]
            isOneToOne: false
            referencedRelation: "campaign_weeks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votes_invalidated_by_fkey"
            columns: ["invalidated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votes_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votes_voter_user_id_fkey"
            columns: ["voter_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activity_series: {
        Args: { p_campaign?: string; p_days?: number }
        Returns: {
          day: string
          joins: number
          submissions: number
          votes: number
        }[]
      }
      add_campaign_week: { Args: { p_campaign: string }; Returns: string }
      admin_get_user: { Args: { p_user: string }; Returns: Json }
      admin_list_participants: {
        Args: {
          p_campaign?: string
          p_limit?: number
          p_offset?: number
          p_query?: string
          p_status?: Database["public"]["Enums"]["participation_status"]
        }
        Returns: {
          account_status: Database["public"]["Enums"]["account_status"]
          avatar_path: string
          campaigns: Json
          email: string
          full_name: string
          participant_id: string
          participant_number: string
          phone: string
          registered_at: string
          total_count: number
          user_id: string
        }[]
      }
      admin_list_users: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_role?: string
          p_search?: string
          p_status?: Database["public"]["Enums"]["account_status"]
        }
        Returns: {
          account_status: Database["public"]["Enums"]["account_status"]
          avatar_path: string
          created_at: string
          email: string
          full_name: string
          is_super_admin: boolean
          participant_id: string
          participant_number: string
          staff_campaigns: number
          total: number
          user_id: string
        }[]
      }
      admin_media_library: {
        Args: {
          p_campaign: string
          p_kind?: Database["public"]["Enums"]["media_kind"]
          p_limit?: number
          p_offset?: number
          p_query?: string
          p_statuses?: Database["public"]["Enums"]["submission_status"][]
          p_week?: string
        }
        Returns: {
          duration_seconds: number
          full_name: string
          height: number
          kind: Database["public"]["Enums"]["media_kind"]
          media_id: string
          mime_type: string
          original_filename: string
          participant_id: string
          participant_number: string
          size_bytes: number
          storage_path: string
          submission_id: string
          submission_status: Database["public"]["Enums"]["submission_status"]
          submission_title: string
          thumbnail_path: string
          total_bytes: number
          total_count: number
          uploaded_at: string
          week_number: number
          width: number
        }[]
      }
      analytics_scope: { Args: { p_campaign?: string }; Returns: string[] }
      apply_campaign_schedule: { Args: { p_campaign: string }; Returns: number }
      assign_campaign_staff: {
        Args: {
          p_campaign: string
          p_email: string
          p_permissions?: Json
          p_role: Database["public"]["Enums"]["campaign_role"]
        }
        Returns: string
      }
      become_participant: {
        Args: { p_bio?: string; p_full_name: string; p_phone: string }
        Returns: string
      }
      bootstrap_super_admin: { Args: { p_email: string }; Returns: string }
      campaign_is_public: {
        Args: { p_status: Database["public"]["Enums"]["campaign_status"] }
        Returns: boolean
      }
      campaign_vote_stats: { Args: { p_campaign: string }; Returns: Json }
      can_edit_voting: { Args: { p_campaign: string }; Returns: boolean }
      can_read_submission_object: { Args: { p_name: string }; Returns: boolean }
      can_see_vote_totals: { Args: { p_campaign: string }; Returns: boolean }
      can_submit_for_week: {
        Args: { p_campaign_participant: string; p_week: string }
        Returns: boolean
      }
      can_upload_submission_object: {
        Args: { p_name: string }
        Returns: boolean
      }
      cast_vote: {
        Args: {
          p_ip_hash: string
          p_ip_net_hash: string
          p_submission: string
          p_ua_hash: string
          p_voter_key: string
          p_voter_user: string
        }
        Returns: Json
      }
      claim_media_export: {
        Args: { p_export: string; p_lease_seconds?: number }
        Returns: {
          attempts: number
          campaign_id: string
          campaign_week_id: string | null
          completed_at: string | null
          created_at: string
          error: string | null
          expires_at: string | null
          file_count: number
          id: string
          include_statuses: Database["public"]["Enums"]["submission_status"][]
          lease_until: string | null
          media_ids: string[] | null
          parts: NonNullable<Json>
          requested_by: string
          scope: string
          started_at: string | null
          status: Database["public"]["Enums"]["export_status"]
          total_bytes: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "media_exports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      compute_overall_ranking: {
        Args: { p_campaign: string }
        Returns: {
          campaign_participant_id: string
          rank_position: number
          votes: number
          weekly: Json
        }[]
      }
      compute_week_ranking: {
        Args: { p_week: string }
        Returns: {
          campaign_participant_id: string
          rank_position: number
          submission_id: string
          votes: number
        }[]
      }
      create_campaign_with_weeks: { Args: { p: Json }; Returns: string }
      create_submission: {
        Args: { p_caption?: string; p_title: string; p_week: string }
        Returns: string
      }
      current_participant_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dashboard_stats: { Args: { p_campaign?: string }; Returns: Json }
      delete_campaign: { Args: { p_campaign: string }; Returns: undefined }
      delete_campaign_week: { Args: { p_week: string }; Returns: undefined }
      detect_suspicious_votes: { Args: { p_since?: string }; Returns: number }
      disqualify_participant: {
        Args: { p_campaign_participant: string; p_reason: string }
        Returns: undefined
      }
      emit_notification: {
        Args: {
          p_body?: string
          p_data?: Json
          p_link?: string
          p_title: string
          p_type: string
          p_user: string
        }
        Returns: string
      }
      engagement_stats: { Args: { p_campaign: string }; Returns: Json }
      grant_submission_exception: {
        Args: {
          p_campaign_participant: string
          p_expires_at: string
          p_reason: string
          p_week: string
        }
        Returns: undefined
      }
      grant_super_admin: { Args: { p_user: string }; Returns: undefined }
      has_campaign_role: {
        Args: {
          p_campaign: string
          p_roles?: Database["public"]["Enums"]["campaign_role"][]
          p_user?: string
        }
        Returns: boolean
      }
      hit_rate_limit: {
        Args: { p_bucket: string; p_limit: number; p_window: string }
        Returns: boolean
      }
      invalidate_votes: {
        Args: { p_reason: string; p_votes: string[] }
        Returns: number
      }
      is_active_user: { Args: { p_user?: string }; Returns: boolean }
      is_campaign_admin: { Args: { p_campaign: string }; Returns: boolean }
      is_campaign_staff: { Args: { p_campaign: string }; Returns: boolean }
      is_staff: { Args: { p_user?: string }; Returns: boolean }
      is_staff_of_participant: {
        Args: { p_participant: string }
        Returns: boolean
      }
      is_staff_of_user: { Args: { p_user: string }; Returns: boolean }
      is_super_admin: { Args: { p_user?: string }; Returns: boolean }
      is_valid_voting_rules: { Args: { p: Json }; Returns: boolean }
      join_campaign: {
        Args: { p_accept_terms: boolean; p_campaign: string }
        Returns: string
      }
      list_audit_logs: {
        Args: {
          p_action?: string
          p_actor?: string
          p_before?: string
          p_before_id?: string
          p_campaign?: string
          p_limit?: number
          p_subject?: string
        }
        Returns: {
          action: string
          actor_email: string
          actor_id: string
          actor_name: string
          campaign_id: string
          campaign_title: string
          created_at: string
          diff: Json
          entity_id: string
          entity_type: string
          id: string
          subject_id: string
          subject_name: string
        }[]
      }
      list_campaign_staff: {
        Args: { p_campaign: string }
        Returns: {
          assigned_at: string
          email: string
          full_name: string
          permissions: Json
          role: Database["public"]["Enums"]["campaign_role"]
          user_id: string
        }[]
      }
      log_moderation: {
        Args: {
          p_from: Database["public"]["Enums"]["submission_status"]
          p_reason: string
          p_submission: string
          p_to: Database["public"]["Enums"]["submission_status"]
        }
        Returns: undefined
      }
      log_report_export: {
        Args: {
          p_campaign: string
          p_format: string
          p_report: string
          p_rows: number
        }
        Returns: undefined
      }
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
      media_export_manifest: {
        Args: { p_export: string }
        Returns: {
          campaign_slug: string
          full_name: string
          media_id: string
          mime_type: string
          original_filename: string
          participant_number: string
          size_bytes: number
          storage_path: string
          submission_status: Database["public"]["Enums"]["submission_status"]
          submission_title: string
          theme_title: string
          uploaded_at: string
          week_number: number
        }[]
      }
      moderation_queue: {
        Args: {
          p_campaign?: string
          p_limit?: number
          p_offset?: number
          p_status?: Database["public"]["Enums"]["submission_status"]
        }
        Returns: {
          campaign_id: string
          campaign_title: string
          caption: string
          full_name: string
          media: Json
          participant_id: string
          participant_number: string
          rejection_reason: string
          status: Database["public"]["Enums"]["submission_status"]
          submission_id: string
          submitted_at: string
          theme_title: string
          title: string
          total_count: number
          week_number: number
        }[]
      }
      normalize_staff_permissions: {
        Args: { p: Json; p_role: Database["public"]["Enums"]["campaign_role"] }
        Returns: Json
      }
      notify_campaign: {
        Args: {
          p_audience: string
          p_body: string
          p_campaign: string
          p_dedupe_key?: string
          p_link?: string
          p_title: string
          p_type: string
        }
        Returns: number
      }
      overall_leaderboard: {
        Args: { p_campaign: string }
        Returns: {
          avatar_path: string
          full_name: string
          participant_number: string
          previous_rank: number
          rank_position: number
          votes: number
          weekly: Json
          weeks_entered: number
        }[]
      }
      owns_submission: { Args: { p_submission: string }; Returns: boolean }
      previous_position: {
        Args: { p_campaign: string; p_cp: string; p_week: string }
        Returns: number
      }
      public_entry: { Args: { p_submission: string }; Returns: Json }
      public_gallery: {
        Args: {
          p_before_at?: string
          p_before_id?: string
          p_campaign: string
          p_kind?: Database["public"]["Enums"]["media_kind"]
          p_limit?: number
          p_query?: string
          p_week?: string
        }
        Returns: {
          approved_at: string
          avatar_path: string
          campaign_week_id: string
          caption: string
          cover_height: number
          cover_kind: Database["public"]["Enums"]["media_kind"]
          cover_media_id: string
          cover_width: number
          full_name: string
          media_count: number
          participant_number: string
          submission_id: string
          theme_title: string
          title: string
          video_count: number
          week_number: number
        }[]
      }
      public_media_object: {
        Args: { p_media: string }
        Returns: {
          kind: Database["public"]["Enums"]["media_kind"]
          mime_type: string
          storage_path: string
          thumbnail_path: string
        }[]
      }
      public_participant: { Args: { p_number: string }; Returns: Json }
      recompute_campaign_schedule: {
        Args: { p_campaign: string }
        Returns: undefined
      }
      reconcile_tallies: { Args: { p_campaign?: string }; Returns: number }
      register_submission_media: {
        Args: {
          p_duration_seconds?: number
          p_height?: number
          p_kind: Database["public"]["Enums"]["media_kind"]
          p_original_filename: string
          p_storage_path: string
          p_submission: string
          p_thumbnail_path: string
          p_user: string
          p_width?: number
        }
        Returns: string
      }
      reinstate_participant: {
        Args: { p_campaign_participant: string }
        Returns: undefined
      }
      remove_campaign_staff: {
        Args: { p_campaign: string; p_user: string }
        Returns: undefined
      }
      remove_submission_media: { Args: { p_media: string }; Returns: string[] }
      reorder_campaign_weeks: {
        Args: { p_campaign: string; p_ids: string[] }
        Returns: undefined
      }
      report_overall: {
        Args: { p_campaign: string }
        Returns: {
          email: string
          full_name: string
          participant_number: string
          rank_position: number
          valid_votes: number
          weekly: Json
          weeks_entered: number
        }[]
      }
      report_participants: {
        Args: { p_campaign: string }
        Returns: {
          accepted_terms_at: string
          approved_entries: number
          disqualified_reason: string
          email: string
          entries: number
          full_name: string
          joined_at: string
          participant_number: string
          phone: string
          status: Database["public"]["Enums"]["participation_status"]
          valid_votes: number
        }[]
      }
      report_submissions: {
        Args: { p_campaign: string }
        Returns: {
          approved_at: string
          caption: string
          full_name: string
          participant_number: string
          photos: number
          rejection_reason: string
          status: Database["public"]["Enums"]["submission_status"]
          submission_id: string
          submitted_at: string
          theme_title: string
          title: string
          valid_votes: number
          videos: number
          week_number: number
        }[]
      }
      report_weekly_votes: {
        Args: { p_campaign: string }
        Returns: {
          entry_title: string
          full_name: string
          participant_number: string
          rank_position: number
          theme_title: string
          valid_votes: number
          week_number: number
        }[]
      }
      request_media_export: {
        Args: {
          p_campaign: string
          p_media_ids?: string[]
          p_scope: string
          p_statuses?: Database["public"]["Enums"]["submission_status"][]
          p_week?: string
        }
        Returns: string
      }
      reschedule_campaign: {
        Args: { p_campaign: string; p_start: string }
        Returns: undefined
      }
      restore_vote: { Args: { p_vote: string }; Returns: undefined }
      revoke_super_admin: { Args: { p_user: string }; Returns: undefined }
      run_scheduler: { Args: Record<PropertyKey, never>; Returns: number }
      send_scheduled_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      set_account_status: {
        Args: {
          p_reason?: string
          p_status: Database["public"]["Enums"]["account_status"]
          p_user: string
        }
        Returns: undefined
      }
      set_campaign_status: {
        Args: { p_action: string; p_campaign: string; p_reason?: string }
        Returns: Database["public"]["Enums"]["campaign_status"]
      }
      set_notification_preferences: {
        Args: { p_disabled: string[] }
        Returns: undefined
      }
      set_week_status: {
        Args: { p_action: string; p_week: string }
        Returns: Database["public"]["Enums"]["week_status"]
      }
      staff_role_label: {
        Args: {
          p_permissions: Json
          p_role: Database["public"]["Enums"]["campaign_role"]
        }
        Returns: string
      }
      submission_id_from_path: { Args: { p_name: string }; Returns: string }
      submission_is_public: { Args: { p_submission: string }; Returns: boolean }
      submit_submission: { Args: { p_submission: string }; Returns: undefined }
      take_leaderboard_snapshots: {
        Args: { p_campaign: string }
        Returns: number
      }
      transition_submission: {
        Args: {
          p_reason?: string
          p_submission: string
          p_to: Database["public"]["Enums"]["submission_status"]
        }
        Returns: undefined
      }
      try_uuid: { Args: { p: string }; Returns: string }
      update_campaign: {
        Args: { p: Json; p_campaign: string }
        Returns: undefined
      }
      update_campaign_settings: {
        Args: { p: Json; p_campaign: string }
        Returns: undefined
      }
      update_campaign_staff: {
        Args: {
          p_campaign: string
          p_can_edit_voting?: boolean
          p_role: Database["public"]["Enums"]["campaign_role"]
          p_user: string
        }
        Returns: undefined
      }
      update_campaign_week: {
        Args: { p: Json; p_week: string }
        Returns: undefined
      }
      update_platform_setting: {
        Args: { p_key: string; p_value: Json }
        Returns: Json
      }
      update_submission: {
        Args: { p_caption?: string; p_submission: string; p_title: string }
        Returns: undefined
      }
      voter_state: {
        Args: { p_submissions: string[]; p_voter_keys: string[] }
        Returns: {
          submission_id: string
          voted: boolean
          votes: number
        }[]
      }
      week_campaign_admin_check: {
        Args: { p_week: string }
        Returns: {
          allowed_media: Database["public"]["Enums"]["media_kind"][]
          campaign_id: string
          created_at: string
          id: string
          max_file_size_mb: number
          max_images: number
          max_video_seconds: number
          max_videos: number
          published_at: string | null
          status: Database["public"]["Enums"]["week_status"]
          submission_deadline: string
          submission_opens_at: string
          theme_description: string | null
          theme_image_path: string | null
          theme_instructions: string | null
          theme_title: string
          updated_at: string
          voting_closes_at: string
          voting_opens_at: string
          week_end: string
          week_number: number
          week_start: string
        }
        SetofOptions: {
          from: "*"
          to: "campaign_weeks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      week_leaderboard: {
        Args: { p_week: string }
        Returns: {
          avatar_path: string
          cover_media_id: string
          full_name: string
          participant_number: string
          previous_rank: number
          rank_position: number
          submission_id: string
          submission_title: string
          votes: number
        }[]
      }
      week_status_rank: {
        Args: { p: Database["public"]["Enums"]["week_status"] }
        Returns: number
      }
      weekly_breakdown: {
        Args: { p_campaign: string }
        Returns: {
          approved: number
          entries: number
          status: Database["public"]["Enums"]["week_status"]
          theme_title: string
          votes: number
          week_number: number
        }[]
      }
      withdraw_from_campaign: {
        Args: { p_campaign: string }
        Returns: undefined
      }
      withdraw_submission: {
        Args: { p_submission: string }
        Returns: undefined
      }
      write_audit: {
        Args: {
          p_action: string
          p_campaign_id?: string
          p_diff?: Json
          p_entity_id: string
          p_entity_type: string
        }
        Returns: undefined
      }
    }
    Enums: {
      account_status: "active" | "suspended"
      app_role: "super_admin"
      campaign_role: "campaign_admin" | "moderator"
      campaign_status:
        | "draft"
        | "published"
        | "upcoming"
        | "active"
        | "paused"
        | "completed"
        | "archived"
        | "cancelled"
      delivery_status: "pending" | "sent" | "failed" | "skipped"
      export_status: "queued" | "processing" | "ready" | "failed" | "expired"
      media_kind: "image" | "video"
      notification_channel: "in_app" | "email" | "sms"
      participation_status: "active" | "disqualified" | "withdrawn"
      submission_status:
        | "draft"
        | "pending_review"
        | "approved"
        | "rejected"
        | "flagged"
        | "withdrawn"
      vote_status: "valid" | "invalidated"
      week_status:
        | "draft"
        | "scheduled"
        | "open"
        | "submissions_closed"
        | "voting"
        | "closed"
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
      account_status: ["active", "suspended"],
      app_role: ["super_admin"],
      campaign_role: ["campaign_admin", "moderator"],
      campaign_status: [
        "draft",
        "published",
        "upcoming",
        "active",
        "paused",
        "completed",
        "archived",
        "cancelled",
      ],
      delivery_status: ["pending", "sent", "failed", "skipped"],
      export_status: ["queued", "processing", "ready", "failed", "expired"],
      media_kind: ["image", "video"],
      notification_channel: ["in_app", "email", "sms"],
      participation_status: ["active", "disqualified", "withdrawn"],
      submission_status: [
        "draft",
        "pending_review",
        "approved",
        "rejected",
        "flagged",
        "withdrawn",
      ],
      vote_status: ["valid", "invalidated"],
      week_status: [
        "draft",
        "scheduled",
        "open",
        "submissions_closed",
        "voting",
        "closed",
      ],
    },
  },
} as const

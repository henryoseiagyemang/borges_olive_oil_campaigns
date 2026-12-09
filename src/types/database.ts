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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_campaign_week: { Args: { p_campaign: string }; Returns: string }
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
      can_edit_voting: { Args: { p_campaign: string }; Returns: boolean }
      create_campaign_with_weeks: { Args: { p: Json }; Returns: string }
      current_participant_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      delete_campaign: { Args: { p_campaign: string }; Returns: undefined }
      delete_campaign_week: { Args: { p_week: string }; Returns: undefined }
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
      grant_super_admin: { Args: { p_user: string }; Returns: undefined }
      has_campaign_role: {
        Args: {
          p_campaign: string
          p_roles?: Database["public"]["Enums"]["campaign_role"][]
          p_user?: string
        }
        Returns: boolean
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
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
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
      recompute_campaign_schedule: {
        Args: { p_campaign: string }
        Returns: undefined
      }
      reinstate_participant: {
        Args: { p_campaign_participant: string }
        Returns: undefined
      }
      remove_campaign_staff: {
        Args: { p_campaign: string; p_user: string }
        Returns: undefined
      }
      reorder_campaign_weeks: {
        Args: { p_campaign: string; p_ids: string[] }
        Returns: undefined
      }
      reschedule_campaign: {
        Args: { p_campaign: string; p_start: string }
        Returns: undefined
      }
      revoke_super_admin: { Args: { p_user: string }; Returns: undefined }
      run_scheduler: { Args: Record<PropertyKey, never>; Returns: number }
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
      set_week_status: {
        Args: { p_action: string; p_week: string }
        Returns: Database["public"]["Enums"]["week_status"]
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
      update_campaign_week: {
        Args: { p: Json; p_week: string }
        Returns: undefined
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
      week_status_rank: {
        Args: { p: Database["public"]["Enums"]["week_status"] }
        Returns: number
      }
      withdraw_from_campaign: {
        Args: { p_campaign: string }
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
      media_kind: "image" | "video"
      notification_channel: "in_app" | "email" | "sms"
      participation_status: "active" | "disqualified" | "withdrawn"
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
      media_kind: ["image", "video"],
      notification_channel: ["in_app", "email", "sms"],
      participation_status: ["active", "disqualified", "withdrawn"],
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

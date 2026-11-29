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
      drop_off_points: {
        Row: {
          accepted_waste: string
          address: string | null
          clear_count: number
          close_time: string
          contact_phone: string | null
          created_at: string
          expires_at: string | null
          id: string
          is_active: boolean
          klaster_lari: string | null
          latitude: number
          liner_fill_percent: number | null
          longitude: number
          name: string
          open_days: number[]
          open_time: string
          operational_notes: string | null
          partner_id: string | null
          pin_category: string
          wilayah_diy: string | null
        }
        Insert: {
          accepted_waste?: string
          address?: string | null
          clear_count?: number
          close_time?: string
          contact_phone?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          klaster_lari?: string | null
          latitude: number
          liner_fill_percent?: number | null
          longitude: number
          name: string
          open_days?: number[]
          open_time?: string
          operational_notes?: string | null
          partner_id?: string | null
          pin_category: string
          wilayah_diy?: string | null
        }
        Update: {
          accepted_waste?: string
          address?: string | null
          clear_count?: number
          close_time?: string
          contact_phone?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          klaster_lari?: string | null
          latitude?: number
          liner_fill_percent?: number | null
          longitude?: number
          name?: string
          open_days?: number[]
          open_time?: string
          operational_notes?: string | null
          partner_id?: string | null
          pin_category?: string
          wilayah_diy?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "drop_off_points_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      event_messages: {
        Row: {
          created_at: string
          event_id: string
          id: string
          message: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          message: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          message?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_messages_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      event_participants: {
        Row: {
          event_id: string
          id: string
          joined_at: string
          status: string
          user_id: string
        }
        Insert: {
          event_id: string
          id?: string
          joined_at?: string
          status?: string
          user_id: string
        }
        Update: {
          event_id?: string
          id?: string
          joined_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          created_at: string
          creator_id: string
          description: string | null
          district_area: string
          drop_off_id: string | null
          end_time: string
          event_master_qr: string | null
          event_type: string
          id: string
          max_quota: number
          meeting_point: string
          poster_url: string | null
          sponsor_id: string | null
          start_time: string
          title: string
        }
        Insert: {
          created_at?: string
          creator_id: string
          description?: string | null
          district_area: string
          drop_off_id?: string | null
          end_time: string
          event_master_qr?: string | null
          event_type: string
          id?: string
          max_quota?: number
          meeting_point: string
          poster_url?: string | null
          sponsor_id?: string | null
          start_time: string
          title: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          description?: string | null
          district_area?: string
          drop_off_id?: string | null
          end_time?: string
          event_master_qr?: string | null
          event_type?: string
          id?: string
          max_quota?: number
          meeting_point?: string
          poster_url?: string | null
          sponsor_id?: string | null
          start_time?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_drop_off_id_fkey"
            columns: ["drop_off_id"]
            isOneToOne: false
            referencedRelation: "drop_off_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_sponsor_id_fkey"
            columns: ["sponsor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      moment_likes: {
        Row: {
          created_at: string
          id: string
          moment_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          moment_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          moment_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_likes_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "plogging_moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_winner_audits: {
        Row: {
          audit_status: string
          created_at: string
          final_rank: number
          id: string
          period_month: string
          reward_id: string | null
          shipping_info: string | null
          snapshot_points: number
          user_id: string
        }
        Insert: {
          audit_status?: string
          created_at?: string
          final_rank: number
          id?: string
          period_month: string
          reward_id?: string | null
          shipping_info?: string | null
          snapshot_points: number
          user_id: string
        }
        Update: {
          audit_status?: string
          created_at?: string
          final_rank?: number
          id?: string
          period_month?: string
          reward_id?: string | null
          shipping_info?: string | null
          snapshot_points?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "monthly_winner_audits_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_winner_audits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      plogging_moments: {
        Row: {
          caption: string
          created_at: string
          distance_km: number | null
          drop_off_id: string | null
          event_id: string | null
          id: string
          likes_count: number
          location_label: string
          photo_url: string
          session_id: string | null
          user_id: string
          weight_kg: number | null
        }
        Insert: {
          caption: string
          created_at?: string
          distance_km?: number | null
          drop_off_id?: string | null
          event_id?: string | null
          id?: string
          likes_count?: number
          location_label: string
          photo_url: string
          session_id?: string | null
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          caption?: string
          created_at?: string
          distance_km?: number | null
          drop_off_id?: string | null
          event_id?: string | null
          id?: string
          likes_count?: number
          location_label?: string
          photo_url?: string
          session_id?: string | null
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "plogging_moments_drop_off_id_fkey"
            columns: ["drop_off_id"]
            isOneToOne: false
            referencedRelation: "drop_off_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plogging_moments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plogging_moments_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "plogging_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plogging_moments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      plogging_sessions: {
        Row: {
          co2_reduced_kg: number
          created_at: string
          distance_km: number
          drop_off_id: string
          duration_sec: number
          estimated_weight_kg: number
          event_id: string | null
          id: string
          passed_hotspot_id: string | null
          points_earned: number
          proof_photo_url: string | null
          qr_receipt_code: string | null
          route_polyline: string
          submission_channel: string
          user_id: string
          verification_status: string
          waste_category: string
          waste_size: string | null
        }
        Insert: {
          co2_reduced_kg: number
          created_at?: string
          distance_km: number
          drop_off_id: string
          duration_sec: number
          estimated_weight_kg: number
          event_id?: string | null
          id?: string
          passed_hotspot_id?: string | null
          points_earned: number
          proof_photo_url?: string | null
          qr_receipt_code?: string | null
          route_polyline: string
          submission_channel?: string
          user_id: string
          verification_status?: string
          waste_category: string
          waste_size?: string | null
        }
        Update: {
          co2_reduced_kg?: number
          created_at?: string
          distance_km?: number
          drop_off_id?: string
          duration_sec?: number
          estimated_weight_kg?: number
          event_id?: string | null
          id?: string
          passed_hotspot_id?: string | null
          points_earned?: number
          proof_photo_url?: string | null
          qr_receipt_code?: string | null
          route_polyline?: string
          submission_channel?: string
          user_id?: string
          verification_status?: string
          waste_category?: string
          waste_size?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plogging_sessions_drop_off_id_fkey"
            columns: ["drop_off_id"]
            isOneToOne: false
            referencedRelation: "drop_off_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plogging_sessions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plogging_sessions_passed_hotspot_id_fkey"
            columns: ["passed_hotspot_id"]
            isOneToOne: false
            referencedRelation: "drop_off_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plogging_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          created_at: string
          id: string
          partner_id: string | null
          period_month: string
          rank_tier: string
          reward_title: string
          reward_type: string
          voucher_code: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          partner_id?: string | null
          period_month: string
          rank_tier: string
          reward_title: string
          reward_type: string
          voucher_code?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          partner_id?: string | null
          period_month?: string
          rank_tier?: string
          reward_title?: string
          reward_type?: string
          voucher_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rewards_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_code: string
          id: string
          unlocked_at: string
          user_id: string
        }
        Insert: {
          badge_code: string
          id?: string
          unlocked_at?: string
          user_id: string
        }
        Update: {
          badge_code?: string
          id?: string
          unlocked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          account_status: string
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          has_vest: boolean
          id: string
          lifetime_co2_kg: number
          lifetime_distance_km: number
          lifetime_weight_kg: number
          monthly_points: number
          role: string
        }
        Insert: {
          account_status?: string
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name: string
          has_vest?: boolean
          id: string
          lifetime_co2_kg?: number
          lifetime_distance_km?: number
          lifetime_weight_kg?: number
          monthly_points?: number
          role?: string
        }
        Update: {
          account_status?: string
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          has_vest?: boolean
          id?: string
          lifetime_co2_kg?: number
          lifetime_distance_km?: number
          lifetime_weight_kg?: number
          monthly_points?: number
          role?: string
        }
        Relationships: []
      }
      vest_serials: {
        Row: {
          claimed_at: string | null
          claimed_by_user_id: string | null
          is_claimed: boolean
          serial_code: string
        }
        Insert: {
          claimed_at?: string | null
          claimed_by_user_id?: string | null
          is_claimed?: boolean
          serial_code: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by_user_id?: string | null
          is_claimed?: boolean
          serial_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "vest_serials_claimed_by_user_id_fkey"
            columns: ["claimed_by_user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      approve_monthly_top_10: {
        Args: { p_period_month: string }
        Returns: Json
      }
      claim_vest_serial: { Args: { p_serial_code: string }; Returns: Json }
      current_user_role: { Args: never; Returns: string }
      current_user_status: { Args: never; Returns: string }
      disqualify_plogging_session: {
        Args: { p_session_id: string }
        Returns: Json
      }
      get_monthly_leaderboard: {
        Args: { p_limit?: number }
        Returns: {
          avatar_url: string
          full_name: string
          has_vest: boolean
          lifetime_co2_kg: number
          lifetime_weight_kg: number
          monthly_points: number
          rank: number
          user_id: string
        }[]
      }
      get_my_leaderboard_rank: {
        Args: never
        Returns: {
          monthly_points: number
          points_to_top_10: number
          rank: number
          top_10_cutoff_points: number
        }[]
      }
      get_my_rewards: {
        Args: never
        Returns: {
          audit_id: string
          audit_status: string
          final_rank: number
          period_month: string
          rank_tier: string
          reward_id: string
          reward_title: string
          reward_type: string
          shipping_info: string
          snapshot_points: number
          voucher_code: string
        }[]
      }
      get_partner_rewards: {
        Args: never
        Returns: {
          created_at: string
          id: string
          partner_id: string | null
          period_month: string
          rank_tier: string
          reward_title: string
          reward_type: string
          voucher_code: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "rewards"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_public_profiles: {
        Args: { p_user_ids: string[] }
        Returns: {
          avatar_url: string
          full_name: string
          has_vest: boolean
          id: string
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      submit_plogging_session: {
        Args: {
          p_distance_km: number
          p_drop_off_id: string
          p_duration_sec: number
          p_event_id?: string
          p_liner_fill_percent?: number
          p_passed_hotspot_id?: string
          p_proof_photo_url?: string
          p_qr_receipt_code?: string
          p_route_polyline: string
          p_submission_channel: string
          p_waste_category: string
          p_waste_size?: string
          p_weight_kg: number
        }
        Returns: Json
      }
      update_my_reward_shipping: {
        Args: { p_audit_id: string; p_shipping_info: string }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const

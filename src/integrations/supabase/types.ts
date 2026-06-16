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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_emails: {
        Row: {
          created_at: string
          email: string
        }
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      airports: {
        Row: {
          city: string
          country: string
          iata_code: string
          latitude: number
          longitude: number
          metro_code: string | null
          name: string
          region: string
          region_code: string | null
          timezone: string
        }
        Insert: {
          city: string
          country: string
          iata_code: string
          latitude: number
          longitude: number
          metro_code?: string | null
          name: string
          region: string
          region_code?: string | null
          timezone: string
        }
        Update: {
          city?: string
          country?: string
          iata_code?: string
          latitude?: number
          longitude?: number
          metro_code?: string | null
          name?: string
          region?: string
          region_code?: string | null
          timezone?: string
        }
        Relationships: []
      }
      post_destinations: {
        Row: {
          created_at: string
          iata_code: string
          post_id: string
        }
        Insert: {
          created_at?: string
          iata_code: string
          post_id: string
        }
        Update: {
          created_at?: string
          iata_code?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_destinations_iata_code_fkey"
            columns: ["iata_code"]
            isOneToOne: false
            referencedRelation: "airports"
            referencedColumns: ["iata_code"]
          },
          {
            foreignKeyName: "post_destinations_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          body_markdown: string
          created_at: string
          created_by: string | null
          faqs: Json
          hero_image_alt: string | null
          hero_image_url: string | null
          id: string
          meta_description: string | null
          og_image_url: string | null
          published_at: string | null
          slug: string
          tags: string[]
          title: string
          updated_at: string
        }
        Insert: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          faqs?: Json
          hero_image_alt?: string | null
          hero_image_url?: string | null
          id?: string
          meta_description?: string | null
          og_image_url?: string | null
          published_at?: string | null
          slug: string
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          faqs?: Json
          hero_image_alt?: string | null
          hero_image_url?: string | null
          id?: string
          meta_description?: string | null
          og_image_url?: string | null
          published_at?: string | null
          slug?: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      search_cache: {
        Row: {
          cache_key: string
          created_at: string
          date_window_bucket: string
          destination_iata: string
          id: string
          region_filter: string | null
          results: Json
          trip_type: string
          updated_at: string
          window_end: string | null
          window_start: string | null
        }
        Insert: {
          cache_key: string
          created_at?: string
          date_window_bucket: string
          destination_iata: string
          id?: string
          region_filter?: string | null
          results: Json
          trip_type: string
          updated_at?: string
          window_end?: string | null
          window_start?: string | null
        }
        Update: {
          cache_key?: string
          created_at?: string
          date_window_bucket?: string
          destination_iata?: string
          id?: string
          region_filter?: string | null
          results?: Json
          trip_type?: string
          updated_at?: string
          window_end?: string | null
          window_start?: string | null
        }
        Relationships: []
      }
      subscribers: {
        Row: {
          confirmation_token: string | null
          confirmed: boolean
          confirmed_at: string | null
          email: string
          id: string
          source_post_slug: string | null
          subscribed_at: string
        }
        Insert: {
          confirmation_token?: string | null
          confirmed?: boolean
          confirmed_at?: string | null
          email: string
          id?: string
          source_post_slug?: string | null
          subscribed_at?: string
        }
        Update: {
          confirmation_token?: string | null
          confirmed?: boolean
          confirmed_at?: string | null
          email?: string
          id?: string
          source_post_slug?: string | null
          subscribed_at?: string
        }
        Relationships: []
      }
      cities: {
        Row: { country: string; country_code: string | null; id: string; lat: number | null; lon: number | null; name: string; population: number | null }
        Insert: { country: string; country_code?: string | null; id?: string; lat?: number | null; lon?: number | null; name: string; population?: number | null }
        Update: { country?: string; country_code?: string | null; id?: string; lat?: number | null; lon?: number | null; name?: string; population?: number | null }
        Relationships: []
      }
      cta_clicks: {
        Row: { created_at: string; gateway_iata: string | null; id: string; post_id: string | null; route: string | null; user_id: string | null }
        Insert: { created_at?: string; gateway_iata?: string | null; id?: string; post_id?: string | null; route?: string | null; user_id?: string | null }
        Update: { created_at?: string; gateway_iata?: string | null; id?: string; post_id?: string | null; route?: string | null; user_id?: string | null }
        Relationships: []
      }
      profiles: {
        Row: { created_at: string; display_name: string | null; email: string | null; home_airport_iata: string | null; id: string; home_city: string | null; home_country: string | null; home_metro_code: string | null; onboarded_at: string | null; updated_at: string }
        Insert: { created_at?: string; display_name?: string | null; email?: string | null; home_airport_iata?: string | null; id: string; home_city?: string | null; home_country?: string | null; home_metro_code?: string | null; onboarded_at?: string | null; updated_at?: string }
        Update: { created_at?: string; display_name?: string | null; email?: string | null; home_airport_iata?: string | null; id?: string; home_city?: string | null; home_country?: string | null; home_metro_code?: string | null; onboarded_at?: string | null; updated_at?: string }
        Relationships: []
      }
      saved_destinations: {
        Row: { alert_enabled: boolean; created_at: string; destination_iata: string; id: string; price_threshold: number | null; user_id: string }
        Insert: { alert_enabled?: boolean; created_at?: string; destination_iata: string; id?: string; price_threshold?: number | null; user_id: string }
        Update: { alert_enabled?: boolean; created_at?: string; destination_iata?: string; id?: string; price_threshold?: number | null; user_id?: string }
        Relationships: []
      }
      saved_searches: {
        Row: { alert_enabled: boolean; created_at: string; date_end: string | null; date_start: string | null; date_mode: string | null; destination_iata: string | null; flex_days: number | null; gateway_iata: string | null; id: string; months: number[]; price_threshold: number | null; target_date: string | null; label: string | null; last_seen_price: number | null; origin_tier: string | null; origin_value: string | null; stay_nights: number | null; trip_type: string | null; user_id: string }
        Insert: { alert_enabled?: boolean; created_at?: string; date_end?: string | null; date_start?: string | null; date_mode?: string | null; destination_iata?: string | null; flex_days?: number | null; gateway_iata?: string | null; id?: string; months?: number[]; price_threshold?: number | null; target_date?: string | null; label?: string | null; last_seen_price?: number | null; origin_tier?: string | null; origin_value?: string | null; stay_nights?: number | null; trip_type?: string | null; user_id: string }
        Update: { alert_enabled?: boolean; created_at?: string; date_end?: string | null; date_start?: string | null; date_mode?: string | null; destination_iata?: string | null; flex_days?: number | null; gateway_iata?: string | null; id?: string; months?: number[]; price_threshold?: number | null; target_date?: string | null; label?: string | null; last_seen_price?: number | null; origin_tier?: string | null; origin_value?: string | null; stay_nights?: number | null; trip_type?: string | null; user_id?: string }
        Relationships: []
      }
      search_events: {
        Row: { created_at: string; date_end: string | null; date_start: string | null; destination_iata: string | null; id: string; origin_tier: string | null; origin_value: string | null; user_id: string | null }
        Insert: { created_at?: string; date_end?: string | null; date_start?: string | null; destination_iata?: string | null; id?: string; origin_tier?: string | null; origin_value?: string | null; user_id?: string | null }
        Update: { created_at?: string; date_end?: string | null; date_start?: string | null; destination_iata?: string | null; id?: string; origin_tier?: string | null; origin_value?: string | null; user_id?: string | null }
        Relationships: []
      }
      sent_notifications: {
        Row: { flow: string; id: string; ref: string; sent_at: string; user_id: string }
        Insert: { flow: string; id?: string; ref: string; sent_at?: string; user_id: string }
        Update: { flow?: string; id?: string; ref?: string; sent_at?: string; user_id?: string }
        Relationships: []
      }
      user_destination_interests: {
        Row: { city: string | null; country: string | null; created_at: string; id: string; metro_code: string | null; months: number[]; scope: string; user_id: string; value: string }
        Insert: { city?: string | null; country?: string | null; created_at?: string; id?: string; metro_code?: string | null; months?: number[]; scope: string; user_id: string; value: string }
        Update: { city?: string | null; country?: string | null; created_at?: string; id?: string; metro_code?: string | null; months?: number[]; scope?: string; user_id?: string; value?: string }
        Relationships: []
      }
      user_email_preferences: {
        Row: { enabled: boolean; flow: string; frequency: string | null; updated_at: string; user_id: string }
        Insert: { enabled?: boolean; flow: string; frequency?: string | null; updated_at?: string; user_id: string }
        Update: { enabled?: boolean; flow?: string; frequency?: string | null; updated_at?: string; user_id?: string }
        Relationships: []
      }
      user_preferred_origins: {
        Row: { city: string; country: string; created_at: string; id: string; metro_code: string | null; sort_order: number; user_id: string }
        Insert: { city: string; country: string; created_at?: string; id?: string; metro_code?: string | null; sort_order?: number; user_id: string }
        Update: { city?: string; country?: string; created_at?: string; id?: string; metro_code?: string | null; sort_order?: number; user_id?: string }
        Relationships: []
      }
      user_travel_interests: {
        Row: { created_at: string; id: string; interest: string; user_id: string }
        Insert: { created_at?: string; id?: string; interest: string; user_id: string }
        Update: { created_at?: string; id?: string; interest?: string; user_id?: string }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      homepage_min_prices: {
        Args: never
        Returns: {
          city: string
          destination_iata: string
          min_price: number
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      demand_searched_destinations: { Args: never; Returns: { destination_iata: string; searches: number; cached: boolean }[] }
      demand_wishlist: { Args: never; Returns: { scope: string; value: string; followers: number }[] }
      demand_months: { Args: never; Returns: { month: number; n: number }[] }
      demand_cache_gaps: { Args: never; Returns: { destination_iata: string; demand: number; cached_fresh: boolean; last_cached: string | null }[] }
      demand_saved_gateways: { Args: never; Returns: { gateway_iata: string; saves: number }[] }
      demand_saved_routes: { Args: never; Returns: { gateway_iata: string; destination_iata: string; n: number }[] }
      origin_gateway_fares: {
        Args: {
          p_date_end?: string
          p_date_start?: string
          p_tier: string
          p_value: string
        }
        Returns: {
          city: string
          gateway_iata: string
          leg1_depart: string
          leg1_duration: number
          leg1_price: number
          leg1_stops: number
          origin_iata: string
        }[]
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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

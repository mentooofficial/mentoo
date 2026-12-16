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
      admin_users: {
        Row: {
          id: string
          created_date: string
          coins: number
        }
        ComputedFields: never
        Insert: {
          id: string
          created_date?: string
          coins?: number
        }
        Update: {
          id?: string
          created_date?: string
          coins?: number
        }
        Relationships: []
      }
      mentee_users: {
        Row: {
          id: string
          email: string
          full_name: string
          nickname: string | null
          interest_field: string[]
          my_mentors: string[]
          explanation_style: string | null
          coins: number
          created_date: string
          updated_date: string
        }
        ComputedFields: never
        Insert: {
          id: string
          email?: string
          full_name?: string
          nickname?: string | null
          interest_field?: string[]
          my_mentors?: string[]
          explanation_style?: string | null
          coins?: number
          created_date?: string
          updated_date?: string
        }
        Update: {
          id?: string
          email?: string
          full_name?: string
          nickname?: string | null
          interest_field?: string[]
          my_mentors?: string[]
          explanation_style?: string | null
          coins?: number
          created_date?: string
          updated_date?: string
        }
        Relationships: []
      }
      coin_purchases: {
        Row: {
          id: string
          mentee_id: string
          package_id: string
          coins: number
          price_idr: number
          payment_method: string
          status: string
          created_date: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          mentee_id: string
          package_id: string
          coins: number
          price_idr: number
          payment_method: string
          status?: string
          created_date?: string
        }
        Update: {
          id?: string
          mentee_id?: string
          package_id?: string
          coins?: number
          price_idr?: number
          payment_method?: string
          status?: string
          created_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_purchases_mentee_id_fkey"
            columns: ["mentee_id"]
            isOneToOne: false
            referencedRelation: "mentee_users"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_users: {
        Row: {
          id: string
          email: string
          full_name: string
          phone: string
          status: string
          specialist: string[]
          cv_url: string | null
          coins: number
          privacy_accepted_at: string | null
          privacy_version: string | null
          created_date: string
          updated_date: string
        }
        ComputedFields: never
        Insert: {
          id: string
          email: string
          full_name: string
          phone: string
          status?: string
          specialist?: string[]
          cv_url?: string | null
          coins?: number
          privacy_accepted_at?: string | null
          privacy_version?: string | null
          created_date?: string
          updated_date?: string
        }
        Update: {
          id?: string
          email?: string
          full_name?: string
          phone?: string
          status?: string
          specialist?: string[]
          cv_url?: string | null
          coins?: number
          privacy_accepted_at?: string | null
          privacy_version?: string | null
          created_date?: string
          updated_date?: string
        }
        Relationships: []
      }
      mentor_bots: {
        Row: {
          id: string
          mentor_user_id: string
          name: string
          photo_url: string | null
          institution: string | null
          specialist: string[]
          prompt: string
          personality: string
          is_active: boolean
          verified: boolean
          total_mentees: number
          total_chats: number
          rating: number
          rating_count: number
          created_date: string
          updated_date: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          mentor_user_id: string
          name?: string
          photo_url?: string | null
          institution?: string | null
          specialist?: string[]
          prompt?: string
          personality?: string
          is_active?: boolean
          verified?: boolean
          total_mentees?: number
          total_chats?: number
          rating?: number
          rating_count?: number
          created_date?: string
          updated_date?: string
        }
        Update: {
          id?: string
          mentor_user_id?: string
          name?: string
          photo_url?: string | null
          institution?: string | null
          specialist?: string[]
          prompt?: string
          personality?: string
          is_active?: boolean
          verified?: boolean
          total_mentees?: number
          total_chats?: number
          rating?: number
          rating_count?: number
          created_date?: string
          updated_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentor_bots_mentor_user_id_fkey"
            columns: ["mentor_user_id"]
            isOneToOne: true
            referencedRelation: "mentor_users"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge: {
        Row: {
          id: string
          mentor_bot_id: string
          title: string
          type: string
          content: string
          file_url: string | null
          extracted_text: Json
          is_enabled: boolean
          created_date: string
          updated_date: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          mentor_bot_id: string
          title: string
          type?: string
          content?: string
          file_url?: string | null
          extracted_text?: Json
          is_enabled?: boolean
          created_date?: string
          updated_date?: string
        }
        Update: {
          id?: string
          mentor_bot_id?: string
          title?: string
          type?: string
          content?: string
          file_url?: string | null
          extracted_text?: Json
          is_enabled?: boolean
          created_date?: string
          updated_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_mentor_bot_id_fkey"
            columns: ["mentor_bot_id"]
            isOneToOne: false
            referencedRelation: "mentor_bots"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          id: string
          mentee_id: string
          mentor_bot_id: string
          title: string
          last_message: string | null
          message_count: number
          created_date: string
          updated_date: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          mentee_id: string
          mentor_bot_id: string
          title?: string
          last_message?: string | null
          message_count?: number
          created_date?: string
          updated_date?: string
        }
        Update: {
          id?: string
          mentee_id?: string
          mentor_bot_id?: string
          title?: string
          last_message?: string | null
          message_count?: number
          created_date?: string
          updated_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_sessions_mentee_id_fkey"
            columns: ["mentee_id"]
            isOneToOne: false
            referencedRelation: "mentee_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_sessions_mentor_bot_id_fkey"
            columns: ["mentor_bot_id"]
            isOneToOne: false
            referencedRelation: "mentor_bots"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          id: string
          session_id: string
          role: string
          content: string
          created_date: string
          updated_date: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          session_id: string
          role: string
          content: string
          created_date?: string
          updated_date?: string
        }
        Update: {
          id?: string
          session_id?: string
          role?: string
          content?: string
          created_date?: string
          updated_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_password_requests: {
        Row: {
          id: string
          mentor_user_id: string
          status: string
          reason: string | null
          requested_date: string
          decided_date: string | null
          decided_by: string | null
          used_date: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          mentor_user_id: string
          status?: string
          reason?: string | null
          requested_date?: string
          decided_date?: string | null
          decided_by?: string | null
          used_date?: string | null
        }
        Update: {
          id?: string
          mentor_user_id?: string
          status?: string
          reason?: string | null
          requested_date?: string
          decided_date?: string | null
          decided_by?: string | null
          used_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentor_password_requests_mentor_user_id_fkey"
            columns: ["mentor_user_id"]
            isOneToOne: false
            referencedRelation: "mentor_users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_set_mentor_active: {
        Args: { p_mentor_id: string; p_active: boolean }
        Returns: boolean
      }
      admin_set_mentor_verified: {
        Args: { p_mentor_id: string; p_verified: boolean }
        Returns: boolean
      }
      bootstrap_mentoo_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
      is_mentoo_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
      mentor_request_password_change: {
        Args: { p_reason?: string }
        Returns: string
      }
      mentor_cancel_password_request: {
        Args: Record<string, never>
        Returns: boolean
      }
      admin_decide_password_request: {
        Args: { p_request_id: string; p_approve: boolean }
        Returns: boolean
      }
      mentor_set_new_password: {
        Args: { p_new_password: string }
        Returns: boolean
      }
      mentor_accept_privacy: {
        Args: { p_version: string }
        Returns: boolean
      }
      confirm_coin_purchase: {
        Args: { p_package_id: string; p_payment_method: string }
        Returns: number
      }
      unlock_mentor_bot: {
        Args: { p_bot_id: string }
        Returns: number
      }
      spend_chat_coin: {
        Args: { p_bot_id: string }
        Returns: number
      }
      get_mentor_chat_context: {
        Args: { p_bot_id: string }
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

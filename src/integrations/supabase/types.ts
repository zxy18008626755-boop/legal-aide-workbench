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
      communications: {
        Row: {
          attachment_link: string | null
          channel: string | null
          comm_date: string
          counterparty: string | null
          created_at: string
          follow_up: string | null
          id: string
          matter_id: string | null
          owner_id: string
          participants: string | null
          subject: string
          summary: string | null
          updated_at: string
        }
        Insert: {
          attachment_link?: string | null
          channel?: string | null
          comm_date?: string
          counterparty?: string | null
          created_at?: string
          follow_up?: string | null
          id?: string
          matter_id?: string | null
          owner_id: string
          participants?: string | null
          subject: string
          summary?: string | null
          updated_at?: string
        }
        Update: {
          attachment_link?: string | null
          channel?: string | null
          comm_date?: string
          counterparty?: string | null
          created_at?: string
          follow_up?: string | null
          id?: string
          matter_id?: string | null
          owner_id?: string
          participants?: string | null
          subject?: string
          summary?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communications_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
        ]
      }
      deadlines: {
        Row: {
          basis: string | null
          confirmed: boolean
          created_at: string
          days: number | null
          due_date: string
          id: string
          matter_id: string | null
          matter_text: string
          owner_id: string
          ref_doc: string | null
          remind_date: string | null
          responsible: string | null
          risk: Database["public"]["Enums"]["risk_level"]
          start_date: string | null
          status: Database["public"]["Enums"]["deadline_status"]
          updated_at: string
        }
        Insert: {
          basis?: string | null
          confirmed?: boolean
          created_at?: string
          days?: number | null
          due_date: string
          id?: string
          matter_id?: string | null
          matter_text: string
          owner_id: string
          ref_doc?: string | null
          remind_date?: string | null
          responsible?: string | null
          risk?: Database["public"]["Enums"]["risk_level"]
          start_date?: string | null
          status?: Database["public"]["Enums"]["deadline_status"]
          updated_at?: string
        }
        Update: {
          basis?: string | null
          confirmed?: boolean
          created_at?: string
          days?: number | null
          due_date?: string
          id?: string
          matter_id?: string | null
          matter_text?: string
          owner_id?: string
          ref_doc?: string | null
          remind_date?: string | null
          responsible?: string | null
          risk?: Database["public"]["Enums"]["risk_level"]
          start_date?: string | null
          status?: Database["public"]["Enums"]["deadline_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deadlines_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          author: string | null
          created_at: string
          doc_date: string | null
          file_name: string
          file_type: string | null
          id: string
          link: string | null
          matter_id: string | null
          notes: string | null
          owner_id: string
          reviser: string | null
          sent: boolean
          sent_to: string | null
          updated_at: string
          version: string | null
        }
        Insert: {
          author?: string | null
          created_at?: string
          doc_date?: string | null
          file_name: string
          file_type?: string | null
          id?: string
          link?: string | null
          matter_id?: string | null
          notes?: string | null
          owner_id: string
          reviser?: string | null
          sent?: boolean
          sent_to?: string | null
          updated_at?: string
          version?: string | null
        }
        Update: {
          author?: string | null
          created_at?: string
          doc_date?: string | null
          file_name?: string
          file_type?: string | null
          id?: string
          link?: string | null
          matter_id?: string | null
          notes?: string | null
          owner_id?: string
          reviser?: string | null
          sent?: boolean
          sent_to?: string | null
          updated_at?: string
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: string | null
          created_at: string
          currency: string | null
          description: string
          expense_date: string
          id: string
          matter_id: string | null
          notes: string | null
          owner_id: string
          payer: string | null
          payment_method: string | null
          receipt_link: string | null
          reimbursable: boolean
          status: Database["public"]["Enums"]["expense_status"]
          updated_at: string
        }
        Insert: {
          amount?: number
          category?: string | null
          created_at?: string
          currency?: string | null
          description: string
          expense_date?: string
          id?: string
          matter_id?: string | null
          notes?: string | null
          owner_id: string
          payer?: string | null
          payment_method?: string | null
          receipt_link?: string | null
          reimbursable?: boolean
          status?: Database["public"]["Enums"]["expense_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string | null
          created_at?: string
          currency?: string | null
          description?: string
          expense_date?: string
          id?: string
          matter_id?: string | null
          notes?: string | null
          owner_id?: string
          payer?: string | null
          payment_method?: string | null
          receipt_link?: string | null
          reimbursable?: boolean
          status?: Database["public"]["Enums"]["expense_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
        ]
      }
      matters: {
        Row: {
          assistants: string | null
          authority: string | null
          case_number: string | null
          client: string | null
          created_at: string
          id: string
          name: string
          notes: string | null
          opponent: string | null
          owner: string | null
          owner_id: string
          stage: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["matter_status"]
          type: Database["public"]["Enums"]["matter_type"]
          updated_at: string
        }
        Insert: {
          assistants?: string | null
          authority?: string | null
          case_number?: string | null
          client?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          opponent?: string | null
          owner?: string | null
          owner_id: string
          stage?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["matter_status"]
          type?: Database["public"]["Enums"]["matter_type"]
          updated_at?: string
        }
        Update: {
          assistants?: string | null
          authority?: string | null
          case_number?: string | null
          client?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          opponent?: string | null
          owner?: string | null
          owner_id?: string
          stage?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["matter_status"]
          type?: Database["public"]["Enums"]["matter_type"]
          updated_at?: string
        }
        Relationships: []
      }
      risks: {
        Row: {
          created_at: string
          description: string | null
          id: string
          identified_date: string | null
          impact: string | null
          level: Database["public"]["Enums"]["risk_level"]
          matter_id: string | null
          mitigation: string | null
          notes: string | null
          owner_id: string
          responsible: string | null
          status: Database["public"]["Enums"]["risk_status"]
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          identified_date?: string | null
          impact?: string | null
          level?: Database["public"]["Enums"]["risk_level"]
          matter_id?: string | null
          mitigation?: string | null
          notes?: string | null
          owner_id: string
          responsible?: string | null
          status?: Database["public"]["Enums"]["risk_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          identified_date?: string | null
          impact?: string | null
          level?: Database["public"]["Enums"]["risk_level"]
          matter_id?: string | null
          mitigation?: string | null
          notes?: string | null
          owner_id?: string
          responsible?: string | null
          status?: Database["public"]["Enums"]["risk_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "risks_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
        ]
      }
      todos: {
        Row: {
          blocker: string | null
          collaborator: string | null
          created_at: string
          due_date: string | null
          id: string
          matter_id: string | null
          next_action: string | null
          owner_id: string
          priority: Database["public"]["Enums"]["priority_level"]
          responsible: string | null
          source: string | null
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        Insert: {
          blocker?: string | null
          collaborator?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          matter_id?: string | null
          next_action?: string | null
          owner_id: string
          priority?: Database["public"]["Enums"]["priority_level"]
          responsible?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          blocker?: string | null
          collaborator?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          matter_id?: string | null
          next_action?: string | null
          owner_id?: string
          priority?: Database["public"]["Enums"]["priority_level"]
          responsible?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "todos_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
        ]
      }
      work_logs: {
        Row: {
          billable: boolean
          content: string
          created_at: string
          done: boolean
          handler: string | null
          hours: number | null
          id: string
          log_date: string
          matter_id: string | null
          next_step: string | null
          out_of_scope: boolean
          output: string | null
          owner_id: string
          participants: string | null
          updated_at: string
          work_type: string | null
        }
        Insert: {
          billable?: boolean
          content: string
          created_at?: string
          done?: boolean
          handler?: string | null
          hours?: number | null
          id?: string
          log_date?: string
          matter_id?: string | null
          next_step?: string | null
          out_of_scope?: boolean
          output?: string | null
          owner_id: string
          participants?: string | null
          updated_at?: string
          work_type?: string | null
        }
        Update: {
          billable?: boolean
          content?: string
          created_at?: string
          done?: boolean
          handler?: string | null
          hours?: number | null
          id?: string
          log_date?: string
          matter_id?: string | null
          next_step?: string | null
          out_of_scope?: boolean
          output?: string | null
          owner_id?: string
          participants?: string | null
          updated_at?: string
          work_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_logs_matter_id_fkey"
            columns: ["matter_id"]
            isOneToOne: false
            referencedRelation: "matters"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      deadline_status: "待处理" | "进行中" | "已完成" | "已延期"
      expense_status: "待提交" | "已提交" | "已审批" | "已报销" | "已驳回"
      matter_status: "进行中" | "暂停" | "已结案" | "归档"
      matter_type:
        | "破产"
        | "清算"
        | "重整"
        | "诉讼"
        | "仲裁"
        | "执行"
        | "合同审查"
        | "法律顾问"
        | "专项服务"
        | "其他"
      priority_level: "高" | "中" | "低"
      risk_level: "高" | "中" | "低"
      risk_status: "待评估" | "跟踪中" | "已缓解" | "已化解" | "已发生"
      task_status: "待处理" | "进行中" | "已完成" | "已搁置"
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
    Enums: {
      deadline_status: ["待处理", "进行中", "已完成", "已延期"],
      expense_status: ["待提交", "已提交", "已审批", "已报销", "已驳回"],
      matter_status: ["进行中", "暂停", "已结案", "归档"],
      matter_type: [
        "破产",
        "清算",
        "重整",
        "诉讼",
        "仲裁",
        "执行",
        "合同审查",
        "法律顾问",
        "专项服务",
        "其他",
      ],
      priority_level: ["高", "中", "低"],
      risk_level: ["高", "中", "低"],
      risk_status: ["待评估", "跟踪中", "已缓解", "已化解", "已发生"],
      task_status: ["待处理", "进行中", "已完成", "已搁置"],
    },
  },
} as const

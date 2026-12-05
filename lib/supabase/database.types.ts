
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "attendance_marks": {
                  Row: {
                    "mark": Database["public"]['Enums']["attendance_mark"],"note": string | null,"session_id": string,"student_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "mark": Database["public"]['Enums']["attendance_mark"],"note"?: string | null,"session_id": string,"student_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "mark"?: Database["public"]['Enums']["attendance_mark"],"note"?: string | null,"session_id"?: string,"student_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_marks_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "attendance_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marks_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_sessions": {
                  Row: {
                    "class_id": string,"id": string,"session_date": string,"taken_at": string,"taken_by": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"id"?: string,"session_date": string,"taken_at"?: string,"taken_by"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "class_id"?: string,"id"?: string,"session_date"?: string,"taken_at"?: string,"taken_by"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_sessions_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "class_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sessions_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sessions_taken_by_fkey"
      columns: ["taken_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sessions_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_email": string | null,"actor_id": string | null,"amount": number | null,"created_at": string,"details": NonNullable<Json>,"entity_id": string | null,"entity_type": string,"id": number,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_email"?: string | null,"actor_id"?: string | null,"amount"?: number | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type": string,"id"?: never,"reason"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_email"?: string | null,"actor_id"?: string | null,"amount"?: number | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bill_lines": {
                  Row: {
                    "amount": number,"bill_id": string,"coupon_id": string | null,"course_id": string | null,"created_at": string,"discount_amount": number,"discount_fund": Database["public"]['Enums']["discount_fund"] | null,"discount_source": string | null,"enrollment_id": string | null,"id": string,"kind": Database["public"]['Enums']["bill_line_kind"],"label": string,"standard_amount": number,"waived_at": string | null,"waived_by": string | null,"waived_reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"bill_id": string,"coupon_id"?: string | null,"course_id"?: string | null,"created_at"?: string,"discount_amount"?: number,"discount_fund"?: Database["public"]['Enums']["discount_fund"] | null,"discount_source"?: string | null,"enrollment_id"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["bill_line_kind"],"label": string,"standard_amount": number,"waived_at"?: string | null,"waived_by"?: string | null,"waived_reason"?: string | null
                  }
                  Update: {
                    "amount"?: number,"bill_id"?: string,"coupon_id"?: string | null,"course_id"?: string | null,"created_at"?: string,"discount_amount"?: number,"discount_fund"?: Database["public"]['Enums']["discount_fund"] | null,"discount_source"?: string | null,"enrollment_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["bill_line_kind"],"label"?: string,"standard_amount"?: number,"waived_at"?: string | null,"waived_by"?: string | null,"waived_reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "bill_lines_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "bill_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_lines_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "monthly_bills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_lines_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["bill_id"]
    },{
      foreignKeyName: "bill_lines_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupon_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_lines_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_lines_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_lines_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_lines_waived_by_fkey"
      columns: ["waived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"class_slots": {
                  Row: {
                    "class_id": string,"day": Database["public"]['Enums']["weekday"],"ends_at": string,"id": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"day": Database["public"]['Enums']["weekday"],"ends_at": string,"id"?: string,"starts_at": string
                  }
                  Update: {
                    "class_id"?: string,"day"?: Database["public"]['Enums']["weekday"],"ends_at"?: string,"id"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_slots_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "class_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_slots_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    }
                  ]
                },"class_students": {
                  Row: {
                    "added_by": string | null,"class_id": string,"created_at": string,"enrollment_id": string,"id": string,"joined_on": string,"left_on": string | null,"removed_by": string | null,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"class_id": string,"created_at"?: string,"enrollment_id": string,"id"?: string,"joined_on": string,"left_on"?: string | null,"removed_by"?: string | null,"student_id": string
                  }
                  Update: {
                    "added_by"?: string | null,"class_id"?: string,"created_at"?: string,"enrollment_id"?: string,"id"?: string,"joined_on"?: string,"left_on"?: string | null,"removed_by"?: string | null,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_students_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "class_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_removed_by_fkey"
      columns: ["removed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"classes": {
                  Row: {
                    "capacity": number | null,"course_id": string,"created_at": string,"created_by": string | null,"id": string,"name": string,"note": string | null,"room_id": string | null,"status": Database["public"]['Enums']["class_status"],"teacher_id": string | null,"track_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number | null,"course_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"note"?: string | null,"room_id"?: string | null,"status"?: Database["public"]['Enums']["class_status"],"teacher_id"?: string | null,"track_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "capacity"?: number | null,"course_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"note"?: string | null,"room_id"?: string | null,"status"?: Database["public"]['Enums']["class_status"],"teacher_id"?: string | null,"track_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "classes_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teacher_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"coupon_redemptions": {
                  Row: {
                    "coupon_id": string,"discount_amount": number,"enrollment_id": string,"id": string,"redeemed_at": string,"redeemed_by": string | null,"removed_at": string | null,"removed_by": string | null,"source": string,"student_id": string,"zakat_declared": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "coupon_id": string,"discount_amount": number,"enrollment_id": string,"id"?: string,"redeemed_at"?: string,"redeemed_by"?: string | null,"removed_at"?: string | null,"removed_by"?: string | null,"source": string,"student_id": string,"zakat_declared"?: boolean
                  }
                  Update: {
                    "coupon_id"?: string,"discount_amount"?: number,"enrollment_id"?: string,"id"?: string,"redeemed_at"?: string,"redeemed_by"?: string | null,"removed_at"?: string | null,"removed_by"?: string | null,"source"?: string,"student_id"?: string,"zakat_declared"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupon_redemptions_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupon_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_redeemed_by_fkey"
      columns: ["redeemed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_removed_by_fkey"
      columns: ["removed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "code": string,"course_id": string | null,"created_at": string,"created_by": string | null,"description": string | null,"expires_on": string | null,"fund": Database["public"]['Enums']["discount_fund"],"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["coupon_kind"],"occasion": string,"updated_at": string,"usage_limit": number,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"course_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"expires_on"?: string | null,"fund": Database["public"]['Enums']["discount_fund"],"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["coupon_kind"],"occasion": string,"updated_at"?: string,"usage_limit"?: number,"value": number
                  }
                  Update: {
                    "code"?: string,"course_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"expires_on"?: string | null,"fund"?: Database["public"]['Enums']["discount_fund"],"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["coupon_kind"],"occasion"?: string,"updated_at"?: string,"usage_limit"?: number,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupons_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupons_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"course_fee_history": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"course_id": string | null,"effective_month": string,"fee_type": Database["public"]['Enums']["fee_type"],"id": number,"new_amount": number,"old_amount": number | null,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"course_id"?: string | null,"effective_month": string,"fee_type": Database["public"]['Enums']["fee_type"],"id"?: never,"new_amount": number,"old_amount"?: number | null,"reason": string
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"course_id"?: string | null,"effective_month"?: string,"fee_type"?: Database["public"]['Enums']["fee_type"],"id"?: never,"new_amount"?: number,"old_amount"?: number | null,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_fee_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_fee_history_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"courses": {
                  Row: {
                    "code": string,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"monthly_fee": number,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"monthly_fee": number,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"monthly_fee"?: number,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"discount_ledger": {
                  Row: {
                    "amount": number,"bill_line_id": string,"coupon_id": string | null,"course_id": string,"created_at": string,"enrollment_id": string,"fund": Database["public"]['Enums']["discount_fund"],"id": number,"month": string,"reason": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"bill_line_id": string,"coupon_id"?: string | null,"course_id": string,"created_at"?: string,"enrollment_id": string,"fund": Database["public"]['Enums']["discount_fund"],"id"?: never,"month": string,"reason": string,"student_id": string
                  }
                  Update: {
                    "amount"?: number,"bill_line_id"?: string,"coupon_id"?: string | null,"course_id"?: string,"created_at"?: string,"enrollment_id"?: string,"fund"?: Database["public"]['Enums']["discount_fund"],"id"?: never,"month"?: string,"reason"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discount_ledger_bill_line_id_fkey"
      columns: ["bill_line_id"]
isOneToOne: true
      referencedRelation: "bill_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupon_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"enrollments": {
                  Row: {
                    "admission_status": Database["public"]['Enums']["admission_status"],"admission_waived_at": string | null,"admission_waived_by": string | null,"admission_waived_reason": string | null,"agreed_fee": number | null,"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],"bag_given_on": string | null,"books_given_on": string | null,"classes_per_week": number,"course_id": string | null,"created_at": string,"created_via": Database["public"]['Enums']["created_via"],"discount_ends_after": string | null,"end_month": string | null,"id": string,"preferred_days": (Database["public"]['Enums']["weekday"])[],"start_month": string | null,"student_id": string,"teacher_pref": Database["public"]['Enums']["teacher_pref"],"time_from": string | null,"time_to": string | null,"track_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_status"?: Database["public"]['Enums']["admission_status"],"admission_waived_at"?: string | null,"admission_waived_by"?: string | null,"admission_waived_reason"?: string | null,"agreed_fee"?: number | null,"agreed_fee_fund"?: Database["public"]['Enums']["discount_fund"],"bag_given_on"?: string | null,"books_given_on"?: string | null,"classes_per_week": number,"course_id"?: string | null,"created_at"?: string,"created_via": Database["public"]['Enums']["created_via"],"discount_ends_after"?: string | null,"end_month"?: string | null,"id"?: string,"preferred_days"?: (Database["public"]['Enums']["weekday"])[],"start_month"?: string | null,"student_id": string,"teacher_pref"?: Database["public"]['Enums']["teacher_pref"],"time_from"?: string | null,"time_to"?: string | null,"track_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "admission_status"?: Database["public"]['Enums']["admission_status"],"admission_waived_at"?: string | null,"admission_waived_by"?: string | null,"admission_waived_reason"?: string | null,"agreed_fee"?: number | null,"agreed_fee_fund"?: Database["public"]['Enums']["discount_fund"],"bag_given_on"?: string | null,"books_given_on"?: string | null,"classes_per_week"?: number,"course_id"?: string | null,"created_at"?: string,"created_via"?: Database["public"]['Enums']["created_via"],"discount_ends_after"?: string | null,"end_month"?: string | null,"id"?: string,"preferred_days"?: (Database["public"]['Enums']["weekday"])[],"start_month"?: string | null,"student_id"?: string,"teacher_pref"?: Database["public"]['Enums']["teacher_pref"],"time_from"?: string | null,"time_to"?: string | null,"track_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enrollments_admission_waived_by_fkey"
      columns: ["admission_waived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"families": {
                  Row: {
                    "created_at": string,"created_by": string | null,"email": string | null,"id": string,"name": string,"note": string | null,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"name": string,"note"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"name"?: string,"note"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "families_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_alerts": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"key": string,"kind": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"key": string,"kind": string
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"key"?: string,"kind"?: string
                  }
                  Relationships: [
                    
                  ]
                },"monthly_bills": {
                  Row: {
                    "bill_month": string,"created_at": string,"created_by": string | null,"id": string,"student_id": string,"waived_at": string | null,"waived_by": string | null,"waived_reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bill_month": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"student_id": string,"waived_at"?: string | null,"waived_by"?: string | null,"waived_reason"?: string | null
                  }
                  Update: {
                    "bill_month"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"student_id"?: string,"waived_at"?: string | null,"waived_by"?: string | null,"waived_reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "monthly_bills_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_bills_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_bills_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_bills_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_bills_waived_by_fkey"
      columns: ["waived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_reads": {
                  Row: {
                    "notification_id": string,"profile_id": string,"read_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "notification_id": string,"profile_id": string,"read_at"?: string
                  }
                  Update: {
                    "notification_id"?: string,"profile_id"?: string,"read_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_reads_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: false
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_reads_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "action_state": string | null,"audience": string,"body": string | null,"created_at": string,"data": NonNullable<Json>,"enrollment_id": string | null,"id": string,"kind": Database["public"]['Enums']["notification_kind"],"resolved_at": string | null,"resolved_by": string | null,"student_id": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action_state"?: string | null,"audience"?: string,"body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"enrollment_id"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["notification_kind"],"resolved_at"?: string | null,"resolved_by"?: string | null,"student_id"?: string | null,"title": string
                  }
                  Update: {
                    "action_state"?: string | null,"audience"?: string,"body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"enrollment_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["notification_kind"],"resolved_at"?: string | null,"resolved_by"?: string | null,"student_id"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_allocations": {
                  Row: {
                    "amount": number,"bill_id": string,"id": number,"payment_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"bill_id": string,"id"?: never,"payment_id": string
                  }
                  Update: {
                    "amount"?: number,"bill_id"?: string,"id"?: never,"payment_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_allocations_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "bill_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_allocations_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "monthly_bills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_allocations_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["bill_id"]
    },{
      foreignKeyName: "payment_allocations_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payment_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_allocations_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"email_count": number,"emailed_at": string | null,"family_id": string | null,"id": string,"kind": Database["public"]['Enums']["payment_kind"],"method": string,"note": string | null,"paid_on": string,"receipt_no": string,"received_by": string | null,"reference": string | null,"student_id": string | null,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"email_count"?: number,"emailed_at"?: string | null,"family_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["payment_kind"],"method": string,"note"?: string | null,"paid_on": string,"receipt_no": string,"received_by"?: string | null,"reference"?: string | null,"student_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"email_count"?: number,"emailed_at"?: string | null,"family_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["payment_kind"],"method"?: string,"note"?: string | null,"paid_on"?: string,"receipt_no"?: string,"received_by"?: string | null,"reference"?: string | null,"student_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "family_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_received_by_fkey"
      columns: ["received_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"created_by": string | null,"email": string,"full_name": string,"id": string,"role": Database["public"]['Enums']["app_role"],"status": Database["public"]['Enums']["profile_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"email": string,"full_name": string,"id": string,"role"?: Database["public"]['Enums']["app_role"],"status"?: Database["public"]['Enums']["profile_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"email"?: string,"full_name"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"status"?: Database["public"]['Enums']["profile_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"receipt_counters": {
                  Row: {
                    "last_no": number,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "last_no": number,"year": number
                  }
                  Update: {
                    "last_no"?: number,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"rooms": {
                  Row: {
                    "active": boolean,"capacity": number | null,"created_at": string,"id": string,"name": string,"note": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"capacity"?: number | null,"created_at"?: string,"id"?: string,"name": string,"note"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"capacity"?: number | null,"created_at"?: string,"id"?: string,"name"?: string,"note"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"student_notes": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"student_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_notes_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_notes_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_notes_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"students": {
                  Row: {
                    "address": string | null,"archived_at": string | null,"archived_by": string | null,"billing_stop_at": string | null,"billing_stop_by": string | null,"billing_stop_reason": string | null,"billing_stops_after": string | null,"country_of_origin": string | null,"created_at": string,"created_via": Database["public"]['Enums']["created_via"],"date_of_birth": string | null,"email": string,"existing_student": boolean,"family_id": string | null,"first_name": string,"free_transport": boolean,"free_transport_at": string | null,"free_transport_by": string | null,"free_transport_condition": string | null,"free_transport_note": string | null,"gender": Database["public"]['Enums']["gender"] | null,"guardian_name": string | null,"id": string,"languages": (string)[],"last_name": string,"left_on": string | null,"memorized": string | null,"name_key": string | null,"needs_transport": boolean,"phone": string,"pickup_note": string | null,"quran_level": Database["public"]['Enums']["quran_level"] | null,"reenrolled_at": string | null,"referral": Database["public"]['Enums']["referral_source"] | null,"referral_other": string | null,"registered_at": string,"review_reason": string | null,"status": Database["public"]['Enums']["student_status"],"student_no": number,"transport_fee": number | null,"transport_fee_set_at": string | null,"transport_fee_set_by": string | null,"updated_at": string,"uses_transport": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"archived_at"?: string | null,"archived_by"?: string | null,"billing_stop_at"?: string | null,"billing_stop_by"?: string | null,"billing_stop_reason"?: string | null,"billing_stops_after"?: string | null,"country_of_origin"?: string | null,"created_at"?: string,"created_via": Database["public"]['Enums']["created_via"],"date_of_birth"?: string | null,"email": string,"existing_student"?: boolean,"family_id"?: string | null,"first_name": string,"free_transport"?: boolean,"free_transport_at"?: string | null,"free_transport_by"?: string | null,"free_transport_condition"?: string | null,"free_transport_note"?: string | null,"gender"?: Database["public"]['Enums']["gender"] | null,"guardian_name"?: string | null,"id"?: string,"languages"?: (string)[],"last_name": string,"left_on"?: string | null,"memorized"?: string | null,"name_key"?: never,"needs_transport"?: boolean,"phone": string,"pickup_note"?: string | null,"quran_level"?: Database["public"]['Enums']["quran_level"] | null,"reenrolled_at"?: string | null,"referral"?: Database["public"]['Enums']["referral_source"] | null,"referral_other"?: string | null,"registered_at"?: string,"review_reason"?: string | null,"status"?: Database["public"]['Enums']["student_status"],"student_no"?: number,"transport_fee"?: number | null,"transport_fee_set_at"?: string | null,"transport_fee_set_by"?: string | null,"updated_at"?: string,"uses_transport"?: boolean
                  }
                  Update: {
                    "address"?: string | null,"archived_at"?: string | null,"archived_by"?: string | null,"billing_stop_at"?: string | null,"billing_stop_by"?: string | null,"billing_stop_reason"?: string | null,"billing_stops_after"?: string | null,"country_of_origin"?: string | null,"created_at"?: string,"created_via"?: Database["public"]['Enums']["created_via"],"date_of_birth"?: string | null,"email"?: string,"existing_student"?: boolean,"family_id"?: string | null,"first_name"?: string,"free_transport"?: boolean,"free_transport_at"?: string | null,"free_transport_by"?: string | null,"free_transport_condition"?: string | null,"free_transport_note"?: string | null,"gender"?: Database["public"]['Enums']["gender"] | null,"guardian_name"?: string | null,"id"?: string,"languages"?: (string)[],"last_name"?: string,"left_on"?: string | null,"memorized"?: string | null,"name_key"?: never,"needs_transport"?: boolean,"phone"?: string,"pickup_note"?: string | null,"quran_level"?: Database["public"]['Enums']["quran_level"] | null,"reenrolled_at"?: string | null,"referral"?: Database["public"]['Enums']["referral_source"] | null,"referral_other"?: string | null,"registered_at"?: string,"review_reason"?: string | null,"status"?: Database["public"]['Enums']["student_status"],"student_no"?: number,"transport_fee"?: number | null,"transport_fee_set_at"?: string | null,"transport_fee_set_by"?: string | null,"updated_at"?: string,"uses_transport"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "students_archived_by_fkey"
      columns: ["archived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_billing_stop_by_fkey"
      columns: ["billing_stop_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "family_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_free_transport_by_fkey"
      columns: ["free_transport_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_transport_fee_set_by_fkey"
      columns: ["transport_fee_set_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"submission_guard": {
                  Row: {
                    "created_at": string,"id": number,"key_hash": string,"kind": string,"response": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"key_hash": string,"kind": string,"response"?: Json | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"key_hash"?: string,"kind"?: string,"response"?: Json | null
                  }
                  Relationships: [
                    
                  ]
                },"teacher_courses": {
                  Row: {
                    "course_id": string,"id": string,"teacher_id": string,"track_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"id"?: string,"teacher_id": string,"track_id"?: string | null
                  }
                  Update: {
                    "course_id"?: string,"id"?: string,"teacher_id"?: string,"track_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "teacher_courses_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_courses_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teacher_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_courses_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_courses_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"teacher_salaries": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"effective_from": string,"id": number,"reason": string | null,"teacher_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"effective_from": string,"id"?: never,"reason"?: string | null,"teacher_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"effective_from"?: string,"id"?: never,"reason"?: string | null,"teacher_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teacher_salaries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_salaries_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teacher_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teacher_salaries_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    }
                  ]
                },"teachers": {
                  Row: {
                    "address": string | null,"created_at": string,"created_by": string | null,"email": string | null,"employment_type": Database["public"]['Enums']["employment_type"],"first_name": string,"gender": Database["public"]['Enums']["gender"],"id": string,"joined_on": string,"languages": (string)[],"last_name": string,"left_on": string | null,"notes": string | null,"phone": string | null,"status": Database["public"]['Enums']["teacher_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"employment_type"?: Database["public"]['Enums']["employment_type"],"first_name": string,"gender": Database["public"]['Enums']["gender"],"id"?: string,"joined_on": string,"languages"?: (string)[],"last_name": string,"left_on"?: string | null,"notes"?: string | null,"phone"?: string | null,"status"?: Database["public"]['Enums']["teacher_status"],"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"employment_type"?: Database["public"]['Enums']["employment_type"],"first_name"?: string,"gender"?: Database["public"]['Enums']["gender"],"id"?: string,"joined_on"?: string,"languages"?: (string)[],"last_name"?: string,"left_on"?: string | null,"notes"?: string | null,"phone"?: string | null,"status"?: Database["public"]['Enums']["teacher_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teachers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tracks": {
                  Row: {
                    "course_id": string,"created_at": string,"id": string,"is_active": boolean,"min_classes_per_week": number | null,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"min_classes_per_week"?: number | null,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"min_classes_per_week"?: number | null,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tracks_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "absence_streaks": {
                  Row: {
                    "absences_in_a_row": number | null,"class_id": string,"class_name": string,"guardian_name": string | null,"last_absent": string | null,"phone": string,"since": string | null,"student_id": string,"student_name": string | null,"student_no": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "attendance_marks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sessions_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "class_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sessions_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_records": {
                  Row: {
                    "class_id": string,"class_name": string,"course_id": string,"course_name": string,"mark": Database["public"]['Enums']["attendance_mark"],"note": string | null,"session_date": string,"session_id": string,"student_id": string,"student_name": string | null,"student_no": number,"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "attendance_marks_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "attendance_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sessions_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "class_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sessions_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"bill_summary": {
                  Row: {
                    "balance": number | null,"bill_month": string,"charges": number | null,"created_at": string,"discount": number | null,"gross": number | null,"id": string,"line_count": number | null,"paid": number | null,"status": string | null,"student_id": string,"waived_at": string | null,"waived_by": string | null,"waived_reason": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "monthly_bills_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_bills_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_bills_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_bills_waived_by_fkey"
      columns: ["waived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"class_list": {
                  Row: {
                    "capacity": number | null,"course_id": string,"course_name": string,"id": string,"members": number | null,"name": string,"note": string | null,"room_id": string | null,"room_name": string | null,"search_text": string | null,"slots": Json | null,"status": Database["public"]['Enums']["class_status"],"teacher_gender": Database["public"]['Enums']["gender"] | null,"teacher_id": string | null,"teacher_name": string | null,"track_id": string | null,"track_name": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "classes_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teacher_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"class_roster": {
                  Row: {
                    "archived_at": string | null,"class_id": string,"enrollment_id": string,"gender": Database["public"]['Enums']["gender"] | null,"id": string,"joined_on": string,"left_on": string | null,"preferred_days": (Database["public"]['Enums']["weekday"])[],"student_id": string,"student_name": string | null,"student_no": number,"student_status": Database["public"]['Enums']["student_status"],"teacher_pref": Database["public"]['Enums']["teacher_pref"],"track_id": string | null,"track_name": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "class_students_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "class_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_students_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"coupon_list": {
                  Row: {
                    "code": string,"course_code": string | null,"course_id": string | null,"course_name": string | null,"created_at": string,"description": string | null,"expires_on": string | null,"fund": Database["public"]['Enums']["discount_fund"],"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["coupon_kind"],"months_counted": number | null,"occasion": string,"search_text": string | null,"status": string | null,"total_given": number | null,"usage_limit": number,"uses": number | null,"value": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "coupons_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"discount_ledger_list": {
                  Row: {
                    "amount": number,"archived_at": string | null,"charged_amount": number,"coupon_code": string | null,"coupon_id": string | null,"course_id": string,"course_name": string,"created_at": string,"date_of_birth": string | null,"enrollment_id": string,"full_name": string | null,"fund": Database["public"]['Enums']["discount_fund"],"guardian_name": string | null,"id": number,"month": string,"phone": string,"reason": string,"search_text": string | null,"standard_amount": number,"status": Database["public"]['Enums']["student_status"],"student_id": string,"student_no": number,"track_name": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "discount_ledger_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupon_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_ledger_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"family_list": {
                  Row: {
                    "balance_this_month": number | null,"child_names": (string)[] | null,"children": number | null,"created_at": string,"due_this_month": number | null,"email": string | null,"id": string,"monthly_fee": number | null,"name": string,"note": string | null,"owed_earlier": number | null,"owed_months": number | null,"paid_this_month": number | null,"phone": string | null,"search_text": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"payment_list": {
                  Row: {
                    "amount": number,"created_at": string,"email_count": number,"emailed_at": string | null,"family_id": string | null,"id": string,"kind": Database["public"]['Enums']["payment_kind"],"method": string,"months": (string)[] | null,"note": string | null,"paid_on": string,"payer_name": string | null,"receipt_no": string,"received_by": string | null,"received_by_name": string | null,"reference": string | null,"search_text": string | null,"student_id": string | null,"student_no": number | null,"void_reason": string | null,"voided_at": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "payments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "family_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_received_by_fkey"
      columns: ["received_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_billing"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "student_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"routine_slots": {
                  Row: {
                    "capacity": number | null,"class_id": string,"class_name": string,"course_id": string,"course_name": string,"day": Database["public"]['Enums']["weekday"],"ends_at": string | null,"id": string,"members": number | null,"room_clash": boolean | null,"room_id": string | null,"room_name": string | null,"starts_at": string | null,"teacher_clash": boolean | null,"teacher_id": string | null,"teacher_name": string | null,"track_name": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "class_slots_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "class_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_slots_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teacher_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_teacher_id_fkey"
      columns: ["teacher_id"]
isOneToOne: false
      referencedRelation: "teachers"
      referencedColumns: ["id"]
    }
                  ]
                },"student_billing": {
                  Row: {
                    "archived_at": string | null,"balance_this_month": number | null,"bill_id": string | null,"bill_status": string | null,"billing_stops_after": string | null,"course_ids": (string)[] | null,"courses_label": string | null,"due_this_month": number | null,"email": string,"family_id": string | null,"family_name": string | null,"free_transport": boolean,"full_name": string | null,"guardian_name": string | null,"id": string,"last_paid_on": string | null,"monthly_discount": number | null,"monthly_fee": number | null,"monthly_gross": number | null,"needs_course": boolean | null,"on_billing": boolean | null,"owed_earlier": number | null,"owed_months": number | null,"paid_this_month": number | null,"phone": string,"scholarship": boolean | null,"search_text": string | null,"status": Database["public"]['Enums']["student_status"],"stopped": boolean | null,"student_no": number,"transport_fee": number | null,"transport_fee_not_set": boolean | null,"uses_transport": boolean
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "students_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "family_list"
      referencedColumns: ["id"]
    }
                  ]
                },"student_list": {
                  Row: {
                    "archived_at": string | null,"classes_per_week": number | null,"course_ids": (string)[] | null,"courses_label": string | null,"created_via": Database["public"]['Enums']["created_via"],"date_of_birth": string | null,"email": string,"existing_student": boolean,"first_name": string,"free_transport": boolean,"full_name": string | null,"gender": Database["public"]['Enums']["gender"] | null,"guardian_name": string | null,"has_unstarted": boolean | null,"id": string,"last_name": string,"monthly_fee": number | null,"needs_course": boolean | null,"phone": string,"reenrolled_at": string | null,"referral": Database["public"]['Enums']["referral_source"] | null,"referral_other": string | null,"registered_at": string,"review_reason": string | null,"search_text": string | null,"status": Database["public"]['Enums']["student_status"],"student_no": number,"track_ids": (string)[] | null,"uses_transport": boolean
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"teacher_list": {
                  Row: {
                    "class_count": number | null,"course_ids": (string)[] | null,"courses_label": string | null,"email": string | null,"employment_type": Database["public"]['Enums']["employment_type"],"first_name": string,"full_name": string | null,"gender": Database["public"]['Enums']["gender"],"id": string,"joined_on": string,"languages": (string)[],"last_name": string,"left_on": string | null,"phone": string | null,"salary": number | null,"salary_since": string | null,"search_text": string | null,"status": Database["public"]['Enums']["teacher_status"],"student_count": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "add_enrollment":
{ Args: { "p": Json,"p_start": boolean,"p_student_id": string }; Returns: {
              "admission_status": Database["public"]['Enums']["admission_status"],
"admission_waived_at": string | null,
"admission_waived_by": string | null,
"admission_waived_reason": string | null,
"agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"bag_given_on": string | null,
"books_given_on": string | null,
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"discount_ends_after": string | null,
"end_month": string | null,
"id": string,
"preferred_days": (Database["public"]['Enums']["weekday"])[],
"start_month": string | null,
"student_id": string,
"teacher_pref": Database["public"]['Enums']["teacher_pref"],
"time_from": string | null,
"time_to": string | null,
"track_id": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "enrollments"
        isOneToOne: true
        isSetofReturn: false
      } },
"add_student_note":
{ Args: { "p_body": string,"p_id": string }; Returns: {
              "author_id": string | null,
"body": string,
"created_at": string,
"id": string,
"student_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "student_notes"
        isOneToOne: true
        isSetofReturn: false
      } },
"add_to_family":
{ Args: { "p_family_id": string,"p_student_id": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"email": string | null,
"id": string,
"name": string,
"note": string | null,
"phone": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "families"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_add_student":
{ Args: { "p": Json }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"apply_coupon":
{ Args: { "p_code": string,"p_enrollment_id": string }; Returns: {
              "coupon_id": string,
"discount_amount": number,
"enrollment_id": string,
"id": string,
"redeemed_at": string,
"redeemed_by": string | null,
"removed_at": string | null,
"removed_by": string | null,
"source": string,
"student_id": string,
"zakat_declared": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "coupon_redemptions"
        isOneToOne: true
        isSetofReturn: false
      } },
"archive_student":
{ Args: { "p_id": string }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"assign_to_class":
{ Args: { "p_class_id": string,"p_enrollment_id": string,"p_force"?: boolean }; Returns: Json
                           },
"change_fee":
{ Args: { "p_course_id": string,"p_fee_type": Database["public"]['Enums']["fee_type"],"p_new_amount": number,"p_reason": string }; Returns: {
              "changed_at": string,
"changed_by": string | null,
"course_id": string | null,
"effective_month": string,
"fee_type": Database["public"]['Enums']["fee_type"],
"id": number,
"new_amount": number,
"old_amount": number | null,
"reason": string
            }
                          SetofOptions: {
        from: "*"
        to: "course_fee_history"
        isOneToOne: true
        isSetofReturn: false
      } },
"collected_by_course":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "amount": number,
"course_id": string,
"label": string,
"sort_order": number
            }[]
                           },
"create_coupon":
{ Args: { "p_course_id": string,"p_description": string,"p_expires_on": string,"p_fund": Database["public"]['Enums']["discount_fund"],"p_kind": Database["public"]['Enums']["coupon_kind"],"p_occasion": string,"p_usage_limit": number,"p_value": number }; Returns: {
              "code": string,
"course_id": string | null,
"created_at": string,
"created_by": string | null,
"description": string | null,
"expires_on": string | null,
"fund": Database["public"]['Enums']["discount_fund"],
"id": string,
"is_active": boolean,
"kind": Database["public"]['Enums']["coupon_kind"],
"occasion": string,
"updated_at": string,
"usage_limit": number,
"value": number
            }
                          SetofOptions: {
        from: "*"
        to: "coupons"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_family":
{ Args: { "p_email": string,"p_name": string,"p_note": string,"p_phone": string,"p_student_ids": (string)[] }; Returns: {
              "created_at": string,
"created_by": string | null,
"email": string | null,
"id": string,
"name": string,
"note": string | null,
"phone": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "families"
        isOneToOne: true
        isSetofReturn: false
      } },
"dashboard_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"delete_family":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_room":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_student":
{ Args: { "p_id": string,"p_typed_name": string }; Returns: undefined
                           },
"edit_payment":
{ Args: { "p_id": string,"p_method": string,"p_note": string,"p_paid_on": string,"p_reason": string,"p_received_by": string,"p_reference": string }; Returns: {
              "amount": number,
"created_at": string,
"created_by": string | null,
"email_count": number,
"emailed_at": string | null,
"family_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["payment_kind"],
"method": string,
"note": string | null,
"paid_on": string,
"receipt_no": string,
"received_by": string | null,
"reference": string | null,
"student_id": string | null,
"void_reason": string | null,
"voided_at": string | null,
"voided_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"end_enrollment":
{ Args: { "p_id": string,"p_last_month": string,"p_reason": string }; Returns: {
              "admission_status": Database["public"]['Enums']["admission_status"],
"admission_waived_at": string | null,
"admission_waived_by": string | null,
"admission_waived_reason": string | null,
"agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"bag_given_on": string | null,
"books_given_on": string | null,
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"discount_ends_after": string | null,
"end_month": string | null,
"id": string,
"preferred_days": (Database["public"]['Enums']["weekday"])[],
"start_month": string | null,
"student_id": string,
"teacher_pref": Database["public"]['Enums']["teacher_pref"],
"time_from": string | null,
"time_to": string | null,
"track_id": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "enrollments"
        isOneToOne: true
        isSetofReturn: false
      } },
"end_scholarship":
{ Args: { "p_enrollment_id": string,"p_reason": string }; Returns: {
              "admission_status": Database["public"]['Enums']["admission_status"],
"admission_waived_at": string | null,
"admission_waived_by": string | null,
"admission_waived_reason": string | null,
"agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"bag_given_on": string | null,
"books_given_on": string | null,
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"discount_ends_after": string | null,
"end_month": string | null,
"id": string,
"preferred_days": (Database["public"]['Enums']["weekday"])[],
"start_month": string | null,
"student_id": string,
"teacher_pref": Database["public"]['Enums']["teacher_pref"],
"time_from": string | null,
"time_to": string | null,
"track_id": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "enrollments"
        isOneToOne: true
        isSetofReturn: false
      } },
"enrollment_fee":
{ Args: { "p_enrollment_id": string }; Returns: {
              "coupon_code": string,"discount": number,"fund": Database["public"]['Enums']["discount_fund"],"net": number,"source": string,"standard_fee": number
            }[]
                           },
"enrollment_fee_at":
{ Args: { "p_enrollment_id": string,"p_month": string }; Returns: {
              "coupon_code": string,"coupon_id": string,"discount": number,"fund": Database["public"]['Enums']["discount_fund"],"net": number,"source": string,"standard_fee": number
            }[]
                           },
"family_suggestions":
{ Args: { "p_student_id": string }; Returns: {
              "children": number,"family_id": string,"kind": string,"matched_on": string,"name": string,"student_id": string
            }[]
                           },
"fee_for_month":
{ Args: { "p_course_id": string,"p_fee_type": Database["public"]['Enums']["fee_type"],"p_month": string }; Returns: number
                           },
"generate_monthly_bills":
{ Args: { "p_force"?: boolean }; Returns: Json
                           },
"import_students":
{ Args: { "p_rows": Json }; Returns: Json
                           },
"log_backup_request":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "p_ids": (string)[] }; Returns: number
                           },
"mark_receipt_emailed":
{ Args: { "p_payment_id": string }; Returns: {
              "amount": number,
"created_at": string,
"created_by": string | null,
"email_count": number,
"emailed_at": string | null,
"family_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["payment_kind"],
"method": string,
"note": string | null,
"paid_on": string,
"receipt_no": string,
"received_by": string | null,
"reference": string | null,
"student_id": string | null,
"void_reason": string | null,
"voided_at": string | null,
"voided_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"quote_enrollment":
{ Args: { "p_coupon_code": string,"p_course_id": string }; Returns: Json
                           },
"record_backup_result":
{ Args: { "p": Json }; Returns: Json
                           },
"record_payment":
{ Args: { "p_amount": number,"p_bill_ids": (string)[],"p_family_id": string,"p_method": string,"p_note": string,"p_paid_on": string,"p_received_by": string,"p_reference": string,"p_student_id": string }; Returns: {
              "amount": number,
"created_at": string,
"created_by": string | null,
"email_count": number,
"emailed_at": string | null,
"family_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["payment_kind"],
"method": string,
"note": string | null,
"paid_on": string,
"receipt_no": string,
"received_by": string | null,
"reference": string | null,
"student_id": string | null,
"void_reason": string | null,
"voided_at": string | null,
"voided_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"record_refund":
{ Args: { "p_amount": number,"p_bill_id": string,"p_method": string,"p_paid_on": string,"p_reason": string }; Returns: {
              "amount": number,
"created_at": string,
"created_by": string | null,
"email_count": number,
"emailed_at": string | null,
"family_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["payment_kind"],
"method": string,
"note": string | null,
"paid_on": string,
"receipt_no": string,
"received_by": string | null,
"reference": string | null,
"student_id": string | null,
"void_reason": string | null,
"voided_at": string | null,
"voided_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"remove_coupon":
{ Args: { "p_enrollment_id": string,"p_reason": string }; Returns: undefined
                           },
"remove_from_class":
{ Args: { "p_membership_id": string,"p_reason"?: string }; Returns: undefined
                           },
"remove_from_family":
{ Args: { "p_reason": string,"p_student_id": string }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"resolve_second_course":
{ Args: { "p_choice": string,"p_notification_id": string }; Returns: {
              "action_state": string | null,
"audience": string,
"body": string | null,
"created_at": string,
"data": NonNullable<Json>,
"enrollment_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["notification_kind"],
"resolved_at": string | null,
"resolved_by": string | null,
"student_id": string | null,
"title": string
            }
                          SetofOptions: {
        from: "*"
        to: "notifications"
        isOneToOne: true
        isSetofReturn: false
      } },
"restore_student":
{ Args: { "p_id": string }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"resume_billing":
{ Args: { "p_reason": string,"p_student_id": string }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"run_evening_job":
{ Args: { "p_today"?: string }; Returns: Json
                           },
"save_attendance":
{ Args: { "p_class_id": string,"p_date": string,"p_marks": Json }; Returns: Json
                           },
"save_class":
{ Args: { "p": Json,"p_force"?: boolean,"p_id": string }; Returns: Json
                           },
"save_room":
{ Args: { "p_active": boolean,"p_capacity": number,"p_id": string,"p_name": string,"p_note": string }; Returns: {
              "active": boolean,
"capacity": number | null,
"created_at": string,
"id": string,
"name": string,
"note": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "rooms"
        isOneToOne: true
        isSetofReturn: false
      } },
"save_teacher":
{ Args: { "p": Json,"p_id": string }; Returns: {
              "address": string | null,
"created_at": string,
"created_by": string | null,
"email": string | null,
"employment_type": Database["public"]['Enums']["employment_type"],
"first_name": string,
"gender": Database["public"]['Enums']["gender"],
"id": string,
"joined_on": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"notes": string | null,
"phone": string | null,
"status": Database["public"]['Enums']["teacher_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "teachers"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_admin_role":
{ Args: { "p_profile_id": string,"p_role": Database["public"]['Enums']["app_role"] }; Returns: {
              "created_at": string,
"created_by": string | null,
"email": string,
"full_name": string,
"id": string,
"role": Database["public"]['Enums']["app_role"],
"status": Database["public"]['Enums']["profile_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_admin_status":
{ Args: { "p_profile_id": string,"p_status": Database["public"]['Enums']["profile_status"] }; Returns: {
              "created_at": string,
"created_by": string | null,
"email": string,
"full_name": string,
"id": string,
"role": Database["public"]['Enums']["app_role"],
"status": Database["public"]['Enums']["profile_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_admission_charge":
{ Args: { "p_charge": boolean,"p_enrollment_id": string }; Returns: {
              "admission_status": Database["public"]['Enums']["admission_status"],
"admission_waived_at": string | null,
"admission_waived_by": string | null,
"admission_waived_reason": string | null,
"agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"bag_given_on": string | null,
"books_given_on": string | null,
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"discount_ends_after": string | null,
"end_month": string | null,
"id": string,
"preferred_days": (Database["public"]['Enums']["weekday"])[],
"start_month": string | null,
"student_id": string,
"teacher_pref": Database["public"]['Enums']["teacher_pref"],
"time_from": string | null,
"time_to": string | null,
"track_id": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "enrollments"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_admission_kit":
{ Args: { "p_bag_given_on": string,"p_books_given_on": string,"p_enrollment_id": string }; Returns: {
              "admission_status": Database["public"]['Enums']["admission_status"],
"admission_waived_at": string | null,
"admission_waived_by": string | null,
"admission_waived_reason": string | null,
"agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"bag_given_on": string | null,
"books_given_on": string | null,
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"discount_ends_after": string | null,
"end_month": string | null,
"id": string,
"preferred_days": (Database["public"]['Enums']["weekday"])[],
"start_month": string | null,
"student_id": string,
"teacher_pref": Database["public"]['Enums']["teacher_pref"],
"time_from": string | null,
"time_to": string | null,
"track_id": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "enrollments"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_agreed_fee":
{ Args: { "p_amount": number,"p_enrollment_id": string,"p_fund": Database["public"]['Enums']["discount_fund"] }; Returns: {
              "admission_status": Database["public"]['Enums']["admission_status"],
"admission_waived_at": string | null,
"admission_waived_by": string | null,
"admission_waived_reason": string | null,
"agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"bag_given_on": string | null,
"books_given_on": string | null,
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"discount_ends_after": string | null,
"end_month": string | null,
"id": string,
"preferred_days": (Database["public"]['Enums']["weekday"])[],
"start_month": string | null,
"student_id": string,
"teacher_pref": Database["public"]['Enums']["teacher_pref"],
"time_from": string | null,
"time_to": string | null,
"track_id": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "enrollments"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_coupon_active":
{ Args: { "p_active": boolean,"p_id": string }; Returns: {
              "code": string,
"course_id": string | null,
"created_at": string,
"created_by": string | null,
"description": string | null,
"expires_on": string | null,
"fund": Database["public"]['Enums']["discount_fund"],
"id": string,
"is_active": boolean,
"kind": Database["public"]['Enums']["coupon_kind"],
"occasion": string,
"updated_at": string,
"usage_limit": number,
"value": number
            }
                          SetofOptions: {
        from: "*"
        to: "coupons"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_existing_student":
{ Args: { "p_existing": boolean,"p_id": string }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_student_status":
{ Args: { "p_id": string,"p_left_on": string,"p_note": string,"p_status": Database["public"]['Enums']["student_status"] }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_teacher_salary":
{ Args: { "p_amount": number,"p_effective_from": string,"p_reason": string,"p_teacher_id": string }; Returns: undefined
                           },
"set_transport":
{ Args: { "p_condition": string,"p_fee": number,"p_free": boolean,"p_id": string,"p_note": string,"p_pickup_note": string,"p_uses": boolean }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"start_enrollment":
{ Args: { "p_id": string,"p_month": string }; Returns: {
              "admission_status": Database["public"]['Enums']["admission_status"],
"admission_waived_at": string | null,
"admission_waived_by": string | null,
"admission_waived_reason": string | null,
"agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"bag_given_on": string | null,
"books_given_on": string | null,
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"discount_ends_after": string | null,
"end_month": string | null,
"id": string,
"preferred_days": (Database["public"]['Enums']["weekday"])[],
"start_month": string | null,
"student_id": string,
"teacher_pref": Database["public"]['Enums']["teacher_pref"],
"time_from": string | null,
"time_to": string | null,
"track_id": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "enrollments"
        isOneToOne: true
        isSetofReturn: false
      } },
"stop_billing":
{ Args: { "p_last_month": string,"p_reason": string,"p_student_id": string }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"submit_enrollment":
{ Args: { "p": Json,"p_coupon_code": string }; Returns: Json
                           },
"unread_notification_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"update_backup_settings":
{ Args: { "p": Json }; Returns: undefined
                           },
"update_billing_settings":
{ Args: { "p": Json }; Returns: undefined
                           },
"update_enrollment":
{ Args: { "p": Json,"p_id": string }; Returns: {
              "admission_status": Database["public"]['Enums']["admission_status"],
"admission_waived_at": string | null,
"admission_waived_by": string | null,
"admission_waived_reason": string | null,
"agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"bag_given_on": string | null,
"books_given_on": string | null,
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"discount_ends_after": string | null,
"end_month": string | null,
"id": string,
"preferred_days": (Database["public"]['Enums']["weekday"])[],
"start_month": string | null,
"student_id": string,
"teacher_pref": Database["public"]['Enums']["teacher_pref"],
"time_from": string | null,
"time_to": string | null,
"track_id": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "enrollments"
        isOneToOne: true
        isSetofReturn: false
      } },
"update_enrollment_form_settings":
{ Args: { "p": Json }; Returns: undefined
                           },
"update_family":
{ Args: { "p_email": string,"p_id": string,"p_name": string,"p_note": string,"p_phone": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"email": string | null,
"id": string,
"name": string,
"note": string | null,
"phone": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "families"
        isOneToOne: true
        isSetofReturn: false
      } },
"update_notification_settings":
{ Args: { "p": Json }; Returns: undefined
                           },
"update_organization":
{ Args: { "p_value": Json }; Returns: Json
                           },
"update_student_details":
{ Args: { "p": Json,"p_id": string }; Returns: {
              "address": string | null,
"archived_at": string | null,
"archived_by": string | null,
"billing_stop_at": string | null,
"billing_stop_by": string | null,
"billing_stop_reason": string | null,
"billing_stops_after": string | null,
"country_of_origin": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"date_of_birth": string | null,
"email": string,
"existing_student": boolean,
"family_id": string | null,
"first_name": string,
"free_transport": boolean,
"free_transport_at": string | null,
"free_transport_by": string | null,
"free_transport_condition": string | null,
"free_transport_note": string | null,
"gender": Database["public"]['Enums']["gender"] | null,
"guardian_name": string | null,
"id": string,
"languages": (string)[],
"last_name": string,
"left_on": string | null,
"memorized": string | null,
"name_key": string | null,
"needs_transport": boolean,
"phone": string,
"pickup_note": string | null,
"quran_level": Database["public"]['Enums']["quran_level"] | null,
"reenrolled_at": string | null,
"referral": Database["public"]['Enums']["referral_source"] | null,
"referral_other": string | null,
"registered_at": string,
"review_reason": string | null,
"status": Database["public"]['Enums']["student_status"],
"student_no": number,
"transport_fee": number | null,
"transport_fee_set_at": string | null,
"transport_fee_set_by": string | null,
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"void_payment":
{ Args: { "p_id": string,"p_reason": string }; Returns: {
              "amount": number,
"created_at": string,
"created_by": string | null,
"email_count": number,
"emailed_at": string | null,
"family_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["payment_kind"],
"method": string,
"note": string | null,
"paid_on": string,
"receipt_no": string,
"received_by": string | null,
"reference": string | null,
"student_id": string | null,
"void_reason": string | null,
"voided_at": string | null,
"voided_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"waive_admission":
{ Args: { "p_enrollment_id": string,"p_reason": string }; Returns: {
              "admission_status": Database["public"]['Enums']["admission_status"],
"admission_waived_at": string | null,
"admission_waived_by": string | null,
"admission_waived_reason": string | null,
"agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"bag_given_on": string | null,
"books_given_on": string | null,
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
"discount_ends_after": string | null,
"end_month": string | null,
"id": string,
"preferred_days": (Database["public"]['Enums']["weekday"])[],
"start_month": string | null,
"student_id": string,
"teacher_pref": Database["public"]['Enums']["teacher_pref"],
"time_from": string | null,
"time_to": string | null,
"track_id": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "enrollments"
        isOneToOne: true
        isSetofReturn: false
      } },
"waive_bill":
{ Args: { "p_bill_id": string,"p_reason": string }; Returns: {
              "bill_month": string,
"created_at": string,
"created_by": string | null,
"id": string,
"student_id": string,
"waived_at": string | null,
"waived_by": string | null,
"waived_reason": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "monthly_bills"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            "admission_status": "not_charged"|"due"|"billed"|"waived","app_role": "super_admin"|"admin","attendance_mark": "present"|"absent"|"late"|"excused","bill_line_kind": "course"|"admission"|"transport","class_status": "active"|"closed","coupon_kind": "percent"|"fixed","created_via": "website"|"admin"|"import","discount_fund": "zakat"|"special"|"not_set","employment_type": "full_time"|"part_time"|"volunteer","fee_type": "tuition"|"admission"|"transport","gender": "male"|"female","notification_kind": "new_enrollment"|"needs_review"|"reenrollment"|"second_course"|"import_done"|"bills_created"|"billing_stopped"|"scholarship_ended"|"month_waived"|"refund"|"absence_streak"|"attendance_missing"|"daily_summary"|"unpaid_month"|"backup","payment_kind": "payment"|"refund","profile_status": "active"|"inactive","quran_level": "beginner"|"intermediate"|"advanced","referral_source": "facebook"|"whatsapp"|"youtube"|"website"|"friend_family"|"email"|"other","student_status": "pending"|"pending_review"|"contacted"|"enrolled"|"left"|"cancelled","teacher_pref": "male"|"female"|"none","teacher_status": "active"|"inactive","weekday": "sat"|"sun"|"mon"|"tue"|"wed"|"thu"|"fri"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "admission_status": ["not_charged", "due", "billed", "waived"],"app_role": ["super_admin", "admin"],"attendance_mark": ["present", "absent", "late", "excused"],"bill_line_kind": ["course", "admission", "transport"],"class_status": ["active", "closed"],"coupon_kind": ["percent", "fixed"],"created_via": ["website", "admin", "import"],"discount_fund": ["zakat", "special", "not_set"],"employment_type": ["full_time", "part_time", "volunteer"],"fee_type": ["tuition", "admission", "transport"],"gender": ["male", "female"],"notification_kind": ["new_enrollment", "needs_review", "reenrollment", "second_course", "import_done", "bills_created", "billing_stopped", "scholarship_ended", "month_waived", "refund", "absence_streak", "attendance_missing", "daily_summary", "unpaid_month", "backup"],"payment_kind": ["payment", "refund"],"profile_status": ["active", "inactive"],"quran_level": ["beginner", "intermediate", "advanced"],"referral_source": ["facebook", "whatsapp", "youtube", "website", "friend_family", "email", "other"],"student_status": ["pending", "pending_review", "contacted", "enrolled", "left", "cancelled"],"teacher_pref": ["male", "female", "none"],"teacher_status": ["active", "inactive"],"weekday": ["sat", "sun", "mon", "tue", "wed", "thu", "fri"]
          }
        }
} as const

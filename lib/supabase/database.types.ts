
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
            "audit_log": {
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
                },"enrollments": {
                  Row: {
                    "agreed_fee": number | null,"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],"classes_per_week": number,"course_id": string | null,"created_at": string,"created_via": Database["public"]['Enums']["created_via"],"end_month": string | null,"id": string,"preferred_days": (Database["public"]['Enums']["weekday"])[],"start_month": string | null,"student_id": string,"teacher_pref": Database["public"]['Enums']["teacher_pref"],"time_from": string | null,"time_to": string | null,"track_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_fee"?: number | null,"agreed_fee_fund"?: Database["public"]['Enums']["discount_fund"],"classes_per_week": number,"course_id"?: string | null,"created_at"?: string,"created_via": Database["public"]['Enums']["created_via"],"end_month"?: string | null,"id"?: string,"preferred_days"?: (Database["public"]['Enums']["weekday"])[],"start_month"?: string | null,"student_id": string,"teacher_pref"?: Database["public"]['Enums']["teacher_pref"],"time_from"?: string | null,"time_to"?: string | null,"track_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "agreed_fee"?: number | null,"agreed_fee_fund"?: Database["public"]['Enums']["discount_fund"],"classes_per_week"?: number,"course_id"?: string | null,"created_at"?: string,"created_via"?: Database["public"]['Enums']["created_via"],"end_month"?: string | null,"id"?: string,"preferred_days"?: (Database["public"]['Enums']["weekday"])[],"start_month"?: string | null,"student_id"?: string,"teacher_pref"?: Database["public"]['Enums']["teacher_pref"],"time_from"?: string | null,"time_to"?: string | null,"track_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enrollments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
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
                    "action_state": string | null,"body": string | null,"created_at": string,"data": NonNullable<Json>,"enrollment_id": string | null,"id": string,"kind": Database["public"]['Enums']["notification_kind"],"resolved_at": string | null,"resolved_by": string | null,"student_id": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action_state"?: string | null,"body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"enrollment_id"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["notification_kind"],"resolved_at"?: string | null,"resolved_by"?: string | null,"student_id"?: string | null,"title": string
                  }
                  Update: {
                    "action_state"?: string | null,"body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"enrollment_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["notification_kind"],"resolved_at"?: string | null,"resolved_by"?: string | null,"student_id"?: string | null,"title"?: string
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
                    "address": string | null,"admission_fee_due": boolean,"archived_at": string | null,"archived_by": string | null,"bag_given_on": string | null,"books_given_on": string | null,"country_of_origin": string | null,"created_at": string,"created_via": Database["public"]['Enums']["created_via"],"date_of_birth": string | null,"email": string,"existing_student": boolean,"family_id": string | null,"first_name": string,"free_transport": boolean,"free_transport_at": string | null,"free_transport_by": string | null,"free_transport_condition": string | null,"free_transport_note": string | null,"gender": Database["public"]['Enums']["gender"] | null,"guardian_name": string | null,"id": string,"languages": (string)[],"last_name": string,"left_on": string | null,"memorized": string | null,"name_key": string | null,"needs_transport": boolean,"phone": string,"pickup_note": string | null,"quran_level": Database["public"]['Enums']["quran_level"] | null,"reenrolled_at": string | null,"referral": Database["public"]['Enums']["referral_source"] | null,"referral_other": string | null,"registered_at": string,"review_reason": string | null,"status": Database["public"]['Enums']["student_status"],"student_no": number,"updated_at": string,"uses_transport": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"admission_fee_due"?: boolean,"archived_at"?: string | null,"archived_by"?: string | null,"bag_given_on"?: string | null,"books_given_on"?: string | null,"country_of_origin"?: string | null,"created_at"?: string,"created_via": Database["public"]['Enums']["created_via"],"date_of_birth"?: string | null,"email": string,"existing_student"?: boolean,"family_id"?: string | null,"first_name": string,"free_transport"?: boolean,"free_transport_at"?: string | null,"free_transport_by"?: string | null,"free_transport_condition"?: string | null,"free_transport_note"?: string | null,"gender"?: Database["public"]['Enums']["gender"] | null,"guardian_name"?: string | null,"id"?: string,"languages"?: (string)[],"last_name": string,"left_on"?: string | null,"memorized"?: string | null,"name_key"?: never,"needs_transport"?: boolean,"phone": string,"pickup_note"?: string | null,"quran_level"?: Database["public"]['Enums']["quran_level"] | null,"reenrolled_at"?: string | null,"referral"?: Database["public"]['Enums']["referral_source"] | null,"referral_other"?: string | null,"registered_at"?: string,"review_reason"?: string | null,"status"?: Database["public"]['Enums']["student_status"],"student_no"?: number,"updated_at"?: string,"uses_transport"?: boolean
                  }
                  Update: {
                    "address"?: string | null,"admission_fee_due"?: boolean,"archived_at"?: string | null,"archived_by"?: string | null,"bag_given_on"?: string | null,"books_given_on"?: string | null,"country_of_origin"?: string | null,"created_at"?: string,"created_via"?: Database["public"]['Enums']["created_via"],"date_of_birth"?: string | null,"email"?: string,"existing_student"?: boolean,"family_id"?: string | null,"first_name"?: string,"free_transport"?: boolean,"free_transport_at"?: string | null,"free_transport_by"?: string | null,"free_transport_condition"?: string | null,"free_transport_note"?: string | null,"gender"?: Database["public"]['Enums']["gender"] | null,"guardian_name"?: string | null,"id"?: string,"languages"?: (string)[],"last_name"?: string,"left_on"?: string | null,"memorized"?: string | null,"name_key"?: never,"needs_transport"?: boolean,"phone"?: string,"pickup_note"?: string | null,"quran_level"?: Database["public"]['Enums']["quran_level"] | null,"reenrolled_at"?: string | null,"referral"?: Database["public"]['Enums']["referral_source"] | null,"referral_other"?: string | null,"registered_at"?: string,"review_reason"?: string | null,"status"?: Database["public"]['Enums']["student_status"],"student_no"?: number,"updated_at"?: string,"uses_transport"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "students_archived_by_fkey"
      columns: ["archived_by"]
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
      foreignKeyName: "students_free_transport_by_fkey"
      columns: ["free_transport_by"]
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
            "coupon_list": {
                  Row: {
                    "code": string,"course_code": string | null,"course_id": string | null,"course_name": string | null,"created_at": string,"description": string | null,"expires_on": string | null,"fund": Database["public"]['Enums']["discount_fund"],"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["coupon_kind"],"monthly_discount": number | null,"occasion": string,"search_text": string | null,"status": string | null,"usage_limit": number,"uses": number | null,"value": number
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
                },"student_list": {
                  Row: {
                    "archived_at": string | null,"classes_per_week": number | null,"course_ids": (string)[] | null,"courses_label": string | null,"created_via": Database["public"]['Enums']["created_via"],"date_of_birth": string | null,"email": string,"existing_student": boolean,"first_name": string,"free_transport": boolean,"full_name": string | null,"gender": Database["public"]['Enums']["gender"] | null,"guardian_name": string | null,"has_unstarted": boolean | null,"id": string,"last_name": string,"monthly_fee": number | null,"needs_course": boolean | null,"phone": string,"reenrolled_at": string | null,"referral": Database["public"]['Enums']["referral_source"] | null,"referral_other": string | null,"registered_at": string,"review_reason": string | null,"search_text": string | null,"status": Database["public"]['Enums']["student_status"],"student_no": number,"track_ids": (string)[] | null,"uses_transport": boolean
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "add_enrollment":
{ Args: { "p": Json,"p_start": boolean,"p_student_id": string }; Returns: {
              "agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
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
"admin_add_student":
{ Args: { "p": Json }; Returns: {
              "address": string | null,
"admission_fee_due": boolean,
"archived_at": string | null,
"archived_by": string | null,
"bag_given_on": string | null,
"books_given_on": string | null,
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
"admission_fee_due": boolean,
"archived_at": string | null,
"archived_by": string | null,
"bag_given_on": string | null,
"books_given_on": string | null,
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
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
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
"delete_student":
{ Args: { "p_id": string,"p_typed_name": string }; Returns: undefined
                           },
"end_enrollment":
{ Args: { "p_id": string,"p_last_month": string,"p_reason": string }; Returns: {
              "agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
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
"fee_for_month":
{ Args: { "p_course_id": string,"p_fee_type": Database["public"]['Enums']["fee_type"],"p_month": string }; Returns: number
                           },
"import_students":
{ Args: { "p_rows": Json }; Returns: Json
                           },
"mark_notifications_read":
{ Args: { "p_ids": (string)[] }; Returns: number
                           },
"quote_enrollment":
{ Args: { "p_coupon_code": string,"p_course_id": string,"p_existing_student": boolean }; Returns: Json
                           },
"remove_coupon":
{ Args: { "p_enrollment_id": string,"p_reason": string }; Returns: undefined
                           },
"resolve_second_course":
{ Args: { "p_choice": string,"p_notification_id": string }; Returns: {
              "action_state": string | null,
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
"admission_fee_due": boolean,
"archived_at": string | null,
"archived_by": string | null,
"bag_given_on": string | null,
"books_given_on": string | null,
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
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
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
"set_admission_kit":
{ Args: { "p_bag_given_on": string,"p_books_given_on": string,"p_id": string }; Returns: {
              "address": string | null,
"admission_fee_due": boolean,
"archived_at": string | null,
"archived_by": string | null,
"bag_given_on": string | null,
"books_given_on": string | null,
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
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_agreed_fee":
{ Args: { "p_amount": number,"p_enrollment_id": string,"p_fund": Database["public"]['Enums']["discount_fund"] }; Returns: {
              "agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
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
"admission_fee_due": boolean,
"archived_at": string | null,
"archived_by": string | null,
"bag_given_on": string | null,
"books_given_on": string | null,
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
"admission_fee_due": boolean,
"archived_at": string | null,
"archived_by": string | null,
"bag_given_on": string | null,
"books_given_on": string | null,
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
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_transport":
{ Args: { "p_condition": string,"p_free": boolean,"p_id": string,"p_note": string,"p_pickup_note": string,"p_uses": boolean }; Returns: {
              "address": string | null,
"admission_fee_due": boolean,
"archived_at": string | null,
"archived_by": string | null,
"bag_given_on": string | null,
"books_given_on": string | null,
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
              "agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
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
"submit_enrollment":
{ Args: { "p": Json,"p_coupon_code": string }; Returns: Json
                           },
"unread_notification_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"update_enrollment":
{ Args: { "p": Json,"p_id": string }; Returns: {
              "agreed_fee": number | null,
"agreed_fee_fund": Database["public"]['Enums']["discount_fund"],
"classes_per_week": number,
"course_id": string | null,
"created_at": string,
"created_via": Database["public"]['Enums']["created_via"],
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
"update_organization":
{ Args: { "p_value": Json }; Returns: Json
                           },
"update_student_details":
{ Args: { "p": Json,"p_id": string }; Returns: {
              "address": string | null,
"admission_fee_due": boolean,
"archived_at": string | null,
"archived_by": string | null,
"bag_given_on": string | null,
"books_given_on": string | null,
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
"updated_at": string,
"uses_transport": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "students"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            "app_role": "super_admin"|"admin","coupon_kind": "percent"|"fixed","created_via": "website"|"admin"|"import","discount_fund": "zakat"|"special"|"not_set","fee_type": "tuition"|"admission"|"transport","gender": "male"|"female","notification_kind": "new_enrollment"|"needs_review"|"reenrollment"|"second_course"|"import_done","profile_status": "active"|"inactive","quran_level": "beginner"|"intermediate"|"advanced","referral_source": "facebook"|"whatsapp"|"youtube"|"website"|"friend_family"|"email"|"other","student_status": "pending"|"pending_review"|"contacted"|"enrolled"|"left"|"cancelled","teacher_pref": "male"|"female"|"none","weekday": "sat"|"sun"|"mon"|"tue"|"wed"|"thu"|"fri"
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
            "app_role": ["super_admin", "admin"],"coupon_kind": ["percent", "fixed"],"created_via": ["website", "admin", "import"],"discount_fund": ["zakat", "special", "not_set"],"fee_type": ["tuition", "admission", "transport"],"gender": ["male", "female"],"notification_kind": ["new_enrollment", "needs_review", "reenrollment", "second_course", "import_done"],"profile_status": ["active", "inactive"],"quran_level": ["beginner", "intermediate", "advanced"],"referral_source": ["facebook", "whatsapp", "youtube", "website", "friend_family", "email", "other"],"student_status": ["pending", "pending_review", "contacted", "enrolled", "left", "cancelled"],"teacher_pref": ["male", "female", "none"],"weekday": ["sat", "sun", "mon", "tue", "wed", "thu", "fri"]
          }
        }
} as const

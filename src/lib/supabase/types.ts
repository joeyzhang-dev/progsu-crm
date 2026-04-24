export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      contacts: {
        Row: {
          id: string;
          first_name: string | null;
          last_name: string | null;
          email: string | null;
          phone: string | null;
          organization: string | null;
          role: string | null;
          source: string | null;
          notes: string | null;
          email_subscribed: boolean;
          sms_subscribed: boolean;
          email_unsubscribed_at: string | null;
          sms_unsubscribed_at: string | null;
          owner: string | null;
          status: string | null;
          linkedin_url: string | null;
          referred_by: string | null;
          next_followup_at: string | null;
          next_step: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          first_name?: string | null;
          last_name?: string | null;
          email?: string | null;
          phone?: string | null;
          organization?: string | null;
          role?: string | null;
          source?: string | null;
          notes?: string | null;
          email_subscribed?: boolean;
          sms_subscribed?: boolean;
          email_unsubscribed_at?: string | null;
          sms_unsubscribed_at?: string | null;
          owner?: string | null;
          status?: string | null;
          linkedin_url?: string | null;
          referred_by?: string | null;
          next_followup_at?: string | null;
          next_step?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          first_name?: string | null;
          last_name?: string | null;
          email?: string | null;
          phone?: string | null;
          organization?: string | null;
          role?: string | null;
          source?: string | null;
          notes?: string | null;
          email_subscribed?: boolean;
          sms_subscribed?: boolean;
          email_unsubscribed_at?: string | null;
          sms_unsubscribed_at?: string | null;
          owner?: string | null;
          status?: string | null;
          linkedin_url?: string | null;
          referred_by?: string | null;
          next_followup_at?: string | null;
          next_step?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tags: {
        Row: {
          id: string;
          name: string;
          color: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          color?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          color?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      contact_tags: {
        Row: {
          contact_id: string;
          tag_id: string;
          created_at: string;
        };
        Insert: {
          contact_id: string;
          tag_id: string;
          created_at?: string;
        };
        Update: {
          contact_id?: string;
          tag_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contact_tags_contact_id_fkey";
            columns: ["contact_id"];
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contact_tags_tag_id_fkey";
            columns: ["tag_id"];
            referencedRelation: "tags";
            referencedColumns: ["id"];
          },
        ];
      };
      segments: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          type: string;
          filter_definition: Json | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          type: string;
          filter_definition?: Json | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          type?: string;
          filter_definition?: Json | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      interactions: {
        Row: {
          id: string;
          contact_id: string;
          type: string;
          direction: string;
          subject: string | null;
          summary: string | null;
          outcome: string | null;
          sentiment: string | null;
          action_items: string | null;
          contacted_by: string | null;
          occurred_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          contact_id: string;
          type: string;
          direction: string;
          subject?: string | null;
          summary?: string | null;
          outcome?: string | null;
          sentiment?: string | null;
          action_items?: string | null;
          contacted_by?: string | null;
          occurred_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          contact_id?: string;
          type?: string;
          direction?: string;
          subject?: string | null;
          summary?: string | null;
          outcome?: string | null;
          sentiment?: string | null;
          action_items?: string | null;
          contacted_by?: string | null;
          occurred_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "interactions_contact_id_fkey";
            columns: ["contact_id"];
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      segment_contacts: {
        Row: {
          segment_id: string;
          contact_id: string;
          added_at: string;
        };
        Insert: {
          segment_id: string;
          contact_id: string;
          added_at?: string;
        };
        Update: {
          segment_id?: string;
          contact_id?: string;
          added_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "segment_contacts_segment_id_fkey";
            columns: ["segment_id"];
            referencedRelation: "segments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "segment_contacts_contact_id_fkey";
            columns: ["contact_id"];
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          type: string;
          date: string | null;
          end_date: string | null;
          location: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          type: string;
          date?: string | null;
          end_date?: string | null;
          location?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          type?: string;
          date?: string | null;
          end_date?: string | null;
          location?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_contacts: {
        Row: {
          event_id: string;
          contact_id: string;
          role: string | null;
          sponsorship_tier: string | null;
          sponsorship_value: number | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          event_id: string;
          contact_id: string;
          role?: string | null;
          sponsorship_tier?: string | null;
          sponsorship_value?: number | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          event_id?: string;
          contact_id?: string;
          role?: string | null;
          sponsorship_tier?: string | null;
          sponsorship_value?: number | null;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_contacts_event_id_fkey";
            columns: ["event_id"];
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_contacts_contact_id_fkey";
            columns: ["contact_id"];
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}

import { Database } from 'bun:sqlite'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'

const dataDir = process.env.DATA_DIR || resolve(process.cwd(), 'data')
mkdirSync(dataDir, { recursive: true })

const dbPath = resolve(dataDir, 'job-app-bot.db')

export function runMigrations() {
  const sqlite = new Database(dbPath)
  sqlite.exec('PRAGMA journal_mode = WAL')

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT,
      company TEXT NOT NULL,
      role TEXT,
      location TEXT,
      recruiter_linkedin TEXT,
      recruiter_email TEXT,
      recruiter_phone TEXT,
      job_url TEXT,
      activity_status TEXT,
      alignment_status TEXT,
      candidate_remarks TEXT,
      application_status TEXT,
      follow_up_email_status TEXT,
      account_manager_remarks TEXT,
      ats_platform TEXT,
      source TEXT DEFAULT 'csv',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scanned_emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id TEXT NOT NULL UNIQUE,
      job_id INTEGER REFERENCES jobs(id),
      company TEXT NOT NULL,
      from_address TEXT,
      subject TEXT,
      snippet TEXT,
      date TEXT,
      classification TEXT,
      matched_keywords TEXT,
      scanned_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      status TEXT NOT NULL,
      jobs_count INTEGER,
      emails_count INTEGER,
      error TEXT,
      synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      name TEXT NOT NULL UNIQUE,
      original_name TEXT NOT NULL,
      extracted_text TEXT,
      uploaded_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jobs_company ON jobs(company);
    CREATE INDEX IF NOT EXISTS idx_jobs_application_status ON jobs(application_status);
    CREATE INDEX IF NOT EXISTS idx_scanned_emails_company ON scanned_emails(company);
    CREATE INDEX IF NOT EXISTS idx_scanned_emails_classification ON scanned_emails(classification);
    CREATE INDEX IF NOT EXISTS idx_uploads_category ON uploads(category);

    CREATE TABLE IF NOT EXISTS screenshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER REFERENCES jobs(id),
      url TEXT NOT NULL,
      image TEXT NOT NULL,
      title TEXT,
      status TEXT,
      has_captcha INTEGER DEFAULT 0,
      ats_platform TEXT,
      actions TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_embeddings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      upload_name TEXT NOT NULL UNIQUE,
      embedding TEXT NOT NULL,
      model TEXT NOT NULL DEFAULT 'all-MiniLM-L6-v2',
      embedded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_cover_letters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_url TEXT NOT NULL UNIQUE,
      upload_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_job_cover_letters_job_url ON job_cover_letters(job_url);

    CREATE TABLE IF NOT EXISTS job_descriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_url TEXT NOT NULL UNIQUE,
      raw TEXT NOT NULL,
      skills TEXT,
      company_info TEXT,
      pay TEXT,
      other TEXT,
      language TEXT,
      scraped_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_job_descriptions_job_url ON job_descriptions(job_url);

    CREATE TABLE IF NOT EXISTS linkedin_searches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keywords TEXT NOT NULL,
      city TEXT,
      country TEXT,
      skills TEXT,
      results_count INTEGER NOT NULL DEFAULT 0,
      saved_count INTEGER NOT NULL DEFAULT 0,
      total_available INTEGER,
      results TEXT NOT NULL,
      saved_to_sheet INTEGER DEFAULT 0,
      searched_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_linkedin_searches_searched_at ON linkedin_searches(searched_at);

    CREATE TABLE IF NOT EXISTS linkedin_credentials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      password TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS apply_profile (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone_country_code TEXT,
      phone TEXT,
      linkedin_url TEXT,
      city TEXT,
      state TEXT,
      country TEXT,
      zip_code TEXT,
      salary_expectations TEXT,
      availability TEXT,
      earliest_start_date TEXT,
      work_visa_status TEXT,
      nationality TEXT,
      gender TEXT,
      referral_source TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS form_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_url TEXT,
      job_id INTEGER REFERENCES jobs(id),
      platform TEXT,
      question_text TEXT NOT NULL,
      question_hash TEXT NOT NULL,
      field_type TEXT,
      options TEXT,
      status TEXT NOT NULL,
      answered_value TEXT,
      profile_field TEXT,
      occurrences INTEGER NOT NULL DEFAULT 1,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_form_questions_hash ON form_questions(question_hash);
    CREATE INDEX IF NOT EXISTS idx_form_questions_status ON form_questions(status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_form_questions_unique ON form_questions(question_hash, platform);

    CREATE TABLE IF NOT EXISTS apply_errors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER REFERENCES jobs(id),
      job_url TEXT,
      handler TEXT NOT NULL,
      error_type TEXT NOT NULL,
      error_message TEXT,
      screenshot_id INTEGER REFERENCES screenshots(id),
      steps_completed INTEGER,
      dismissed INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_apply_errors_handler ON apply_errors(handler);
    CREATE INDEX IF NOT EXISTS idx_apply_errors_error_type ON apply_errors(error_type);
    CREATE INDEX IF NOT EXISTS idx_apply_errors_dismissed ON apply_errors(dismissed);

    CREATE TABLE IF NOT EXISTS application_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER REFERENCES jobs(id),
      job_url TEXT NOT NULL,
      company TEXT NOT NULL,
      role TEXT,
      handler TEXT NOT NULL,
      ats_platform TEXT,
      filled_fields TEXT NOT NULL,
      skipped_fields TEXT,
      unanswered_questions TEXT,
      steps_completed INTEGER,
      screenshot_id INTEGER REFERENCES screenshots(id),
      suitability_score INTEGER,
      status TEXT NOT NULL DEFAULT 'pending',
      user_edits TEXT,
      failure_reason TEXT,
      dry_run_time_ms INTEGER,
      reviewed_at TEXT,
      submitted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_application_queue_status ON application_queue(status);
    CREATE INDEX IF NOT EXISTS idx_application_queue_job_id ON application_queue(job_id);

    CREATE TABLE IF NOT EXISTS job_preferences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_blacklist TEXT,
      title_blacklist TEXT,
      work_type TEXT,
      salary_min INTEGER,
      salary_max INTEGER,
      salary_currency TEXT DEFAULT 'EUR',
      min_suitability_score INTEGER DEFAULT 5,
      updated_at TEXT NOT NULL
    );
  `)

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL,
      name TEXT,
      created_at TEXT NOT NULL,
      last_used_at TEXT,
      expires_at TEXT
    );
  `)

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `)

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS experience_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company TEXT NOT NULL,
      role TEXT NOT NULL,
      start_date TEXT,
      end_date TEXT,
      description TEXT NOT NULL,
      skills TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS generated_resumes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER REFERENCES jobs(id),
      company TEXT,
      role TEXT,
      drive_doc_id TEXT,
      drive_url TEXT,
      resume_text TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS generated_cover_letters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_url TEXT,
      company TEXT NOT NULL,
      role TEXT NOT NULL,
      style TEXT NOT NULL,
      content TEXT NOT NULL,
      model_used TEXT,
      generation_time_s TEXT,
      drive_doc_id TEXT,
      drive_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_generated_cover_letters_job_url ON generated_cover_letters(job_url);
  `)

  // Companies, contacts, interviews, timeline and feeds (docs/job-hunt-plan.md)
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_key TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL DEFAULT 'employer',
      website TEXT,
      careers_url TEXT,
      ats_platform TEXT,
      ats_slug TEXT,
      city TEXT,
      notes TEXT,
      watched INTEGER NOT NULL DEFAULT 0,
      last_checked_at TEXT,
      last_check_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      company_id INTEGER REFERENCES companies(id),
      role TEXT,
      email TEXT,
      phone TEXT,
      linkedin_url TEXT,
      xing_url TEXT,
      notes TEXT,
      last_contact_at TEXT,
      follow_up_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_contacts_company_id ON contacts(company_id);

    CREATE TABLE IF NOT EXISTS interviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER NOT NULL REFERENCES jobs(id),
      stage TEXT NOT NULL,
      starts_at TEXT,
      duration_min INTEGER,
      format TEXT,
      location_or_link TEXT,
      contact_ids TEXT,
      prep_notes TEXT,
      outcome TEXT NOT NULL DEFAULT 'pending',
      outcome_notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_interviews_job_id ON interviews(job_id);

    CREATE TABLE IF NOT EXISTS job_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER NOT NULL REFERENCES jobs(id),
      contact_id INTEGER REFERENCES contacts(id),
      type TEXT NOT NULL,
      at TEXT NOT NULL,
      notes TEXT,
      source TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_job_events_job_id ON job_events(job_id);

    CREATE TABLE IF NOT EXISTS job_feed_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      external_id TEXT NOT NULL,
      company_id INTEGER REFERENCES companies(id),
      title TEXT NOT NULL,
      company TEXT,
      location TEXT,
      remote INTEGER,
      url TEXT,
      apply_url TEXT,
      description TEXT,
      salary_min INTEGER,
      salary_max INTEGER,
      salary_currency TEXT,
      employment_type TEXT,
      tags TEXT,
      posted_at TEXT,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      expired_at TEXT,
      seen_by_user INTEGER NOT NULL DEFAULT 0,
      UNIQUE(source, external_id)
    );
    CREATE INDEX IF NOT EXISTS idx_job_feed_items_company_id ON job_feed_items(company_id);
  `)

  // Add columns to existing tables (safe to run multiple times — will fail silently if column exists)
  const addColumnSafe = (table: string, column: string, type: string) => {
    try { sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`) } catch { /* already exists */ }
  }
  addColumnSafe('jobs', 'suitability_score', 'INTEGER')
  addColumnSafe('jobs', 'suitability_reason', 'TEXT')
  addColumnSafe('linkedin_searches', 'logs', 'TEXT')
  addColumnSafe('linkedin_searches', 'total_available', 'INTEGER')
  addColumnSafe('linkedin_searches', 'has_recording', 'INTEGER DEFAULT 0')

  // Structured location
  addColumnSafe('jobs', 'country', 'TEXT')
  addColumnSafe('jobs', 'state', 'TEXT')
  addColumnSafe('jobs', 'city', 'TEXT')

  // Primary resume/cover letter flag
  addColumnSafe('uploads', 'is_primary', 'INTEGER DEFAULT 0')

  // Drive sync tracking
  addColumnSafe('uploads', 'drive_file_id', 'TEXT')
  addColumnSafe('uploads', 'mime_type', 'TEXT')

  // Dual URL tracking
  addColumnSafe('jobs', 'source_url', 'TEXT')

  // Lifecycle timestamps
  addColumnSafe('jobs', 'searched_at', 'TEXT')
  addColumnSafe('jobs', 'drafted_at', 'TEXT')
  addColumnSafe('jobs', 'applied_at', 'TEXT')
  addColumnSafe('jobs', 'expired_at', 'TEXT')
  addColumnSafe('jobs', 'responded_at', 'TEXT')

  // Cover letter scraped metadata
  addColumnSafe('generated_cover_letters', 'location', 'TEXT')
  addColumnSafe('generated_cover_letters', 'industry', 'TEXT')
  addColumnSafe('generated_cover_letters', 'scraped_description', 'TEXT')

  // Companies, recruiters and German job ad details
  addColumnSafe('jobs', 'company_id', 'INTEGER')
  addColumnSafe('jobs', 'via_company_id', 'INTEGER')
  addColumnSafe('jobs', 'contact_id', 'INTEGER')
  addColumnSafe('jobs', 'client_hint', 'TEXT')
  addColumnSafe('jobs', 'salary_min', 'INTEGER')
  addColumnSafe('jobs', 'salary_max', 'INTEGER')
  addColumnSafe('jobs', 'salary_currency', 'TEXT')
  addColumnSafe('jobs', 'employment_type', 'TEXT')
  addColumnSafe('jobs', 'fixed_term_months', 'INTEGER')
  addColumnSafe('jobs', 'home_office', 'TEXT')
  addColumnSafe('jobs', 'ad_language', 'TEXT')
  addColumnSafe('jobs', 'source_ref', 'TEXT')

  // Add index for duplicate detection on job_url
  try { sqlite.exec('CREATE INDEX IF NOT EXISTS idx_jobs_job_url ON jobs(job_url)') } catch { /* already exists */ }

  sqlite.close()
  console.log(`Database initialized at ${dbPath}`)
}

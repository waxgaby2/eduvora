-- Cover the composite foreign key used to associate terms with their school/session.
create index academic_terms_session_school_fk_idx
  on public.academic_terms (session_id, school_id);

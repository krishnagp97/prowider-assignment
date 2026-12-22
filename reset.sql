DO $$
DECLARE
    r RECORD;
BEGIN
    EXECUTE (
        SELECT 'TRUNCATE TABLE ' ||
        string_agg(format('%I.%I', schemaname, tablename), ', ') ||
        ' RESTART IDENTITY CASCADE'
        FROM pg_tables
        WHERE schemaname = 'public'
    );
END $$;
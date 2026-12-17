import psycopg

CONN_STR = "postgresql://postgres:33550336@127.0.0.1:5433/postgres?connect_timeout=5"

def main():
    conn = psycopg.connect(CONN_STR, autocommit=True)
    with conn.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", ("aero_platform",))
        if not cur.fetchone():
            cur.execute("CREATE DATABASE aero_platform")
            print("[OK] Created database aero_platform")
        else:
            print("[OK] Database aero_platform already exists")
    conn.close()

if __name__ == "__main__":
    main()

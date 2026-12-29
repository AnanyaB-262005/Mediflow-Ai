import argparse
from seed_data import init_db

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Initialize MediFlow AI SQLite database.')
    parser.add_argument('--reset', action='store_true', help='Drop all tables and re-seed initial clinic data.')
    args = parser.parse_args()
    init_db(reset=args.reset)
    print('MediFlow AI database initialized successfully.')

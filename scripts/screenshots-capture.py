#!/usr/bin/env python3
"""Headless App Store screenshot capture for EvoEat.

Usage: capture.py <udid> <data-container> <out-dir> [shot-name ...]

Seeds the diary, writes persisted settings + a navigation state into
AsyncStorage, launches the dev client against Metro, waits, screenshots.
"""
import datetime
import json
import os
import sqlite3
import subprocess
import sys
import time
import uuid

UDID, DATA, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
ONLY = set(sys.argv[4:])
BUNDLE = 'com.evanoctave.plately'
AS_DIR = os.path.join(DATA, 'Library', 'Application Support', BUNDLE, 'RCTAsyncLocalStorage_V1')
DB = os.path.join(DATA, 'Documents', 'SQLite', 'plately.db')
TODAY = datetime.date.today()


def seed_db():
    os.makedirs(os.path.dirname(DB), exist_ok=True)
    db = sqlite3.connect(DB)
    db.executescript("""
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, createdAt INTEGER NOT NULL, foodId TEXT, name TEXT NOT NULL,
      grams REAL NOT NULL, photoUri TEXT, source TEXT NOT NULL,
      calories REAL NOT NULL DEFAULT 0, protein REAL NOT NULL DEFAULT 0, carbs REAL NOT NULL DEFAULT 0, fat REAL NOT NULL DEFAULT 0,
      fiber REAL NOT NULL DEFAULT 0, sugar REAL NOT NULL DEFAULT 0, sodium REAL NOT NULL DEFAULT 0, potassium REAL NOT NULL DEFAULT 0,
      calcium REAL NOT NULL DEFAULT 0, iron REAL NOT NULL DEFAULT 0, magnesium REAL NOT NULL DEFAULT 0, vitaminA REAL NOT NULL DEFAULT 0,
      vitaminC REAL NOT NULL DEFAULT 0, vitaminD REAL NOT NULL DEFAULT 0, water REAL NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS idx_entries_day ON entries (day);
    DELETE FROM entries;
    """)

    def ins(dayoff, hour, minute, name, grams, source, cal, p, c, f, water=0, fiber=0, sugar=0, sodium=0,
            potassium=0, calcium=0, iron=0, mag=0, va=0, vc=0, vd=0):
        d = TODAY - datetime.timedelta(days=dayoff)
        ts = int(datetime.datetime(d.year, d.month, d.day, hour, minute).timestamp() * 1000)
        db.execute(
            "INSERT INTO entries (id,day,createdAt,foodId,name,grams,photoUri,source,calories,protein,carbs,fat,fiber,sugar,"
            "sodium,potassium,calcium,iron,magnesium,vitaminA,vitaminC,vitaminD,water) VALUES "
            "(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (uuid.uuid4().hex, d.isoformat(), ts, None, name, grams, None, source, cal, p, c, f, fiber, sugar,
             sodium, potassium, calcium, iron, mag, va, vc, vd, water))

    # Today: a real-looking day, mid-afternoon
    ins(0, 7, 50, 'Greek yogurt with berries', 220, 'search', 210, 18, 24, 5, fiber=3, sugar=14, calcium=220, potassium=320, vc=18, vd=2)
    ins(0, 8, 5, 'Water', 500, 'water', 0, 0, 0, 0, water=500)
    ins(0, 10, 30, 'Flat white', 240, 'search', 120, 7, 9, 6, calcium=210, potassium=300, sodium=85)
    ins(0, 12, 40, 'Chicken burrito bowl', 420, 'photo', 640, 42, 58, 24, fiber=9, sugar=4, sodium=980, potassium=820, iron=4, mag=70, va=120, vc=22, calcium=90)
    ins(0, 13, 10, 'Water', 500, 'water', 0, 0, 0, 0, water=500)
    ins(0, 15, 20, 'Apple', 180, 'search', 95, 0.5, 25, 0.3, fiber=4, sugar=19, potassium=195, vc=8)
    ins(0, 15, 25, 'Water', 250, 'water', 0, 0, 0, 0, water=250)

    # 13 past days, varied, a couple under-logged so the chart has texture
    days = [
        (2140, 148, 232, 66), (1890, 131, 198, 58), (2310, 162, 251, 74), (1760, 118, 190, 54), (2050, 150, 221, 61),
        (1980, 140, 212, 60), (2420, 170, 260, 78), (1640, 112, 176, 50), (2080, 151, 223, 63), (1930, 136, 206, 59),
        (2210, 155, 240, 70), (1870, 128, 200, 56), (2010, 146, 216, 62),
    ]
    meals = [('Oatmeal with banana', 7, 45, 'search'), ('Turkey sandwich', 12, 30, 'search'), ('Salmon with rice', 19, 15, 'photo')]
    split = [0.25, 0.33, 0.42]
    for off, (cal, pr, cb, ft) in enumerate(days, start=1):
        for (name, h, m, src), frac in zip(meals, split):
            ins(off, h, m, name, 350, src, cal * frac, pr * frac, cb * frac, ft * frac, fiber=6 * frac, sugar=20 * frac,
                sodium=1800 * frac, potassium=2400 * frac, calcium=700 * frac, iron=10 * frac, mag=250 * frac, va=500 * frac, vc=60 * frac, vd=8 * frac)
        ins(off, 9, 0, 'Water', 1000, 'water', 0, 0, 0, 0, water=1000)
        ins(off, 16, 0, 'Water', 1250 if off % 3 else 750, 'water', 0, 0, 0, 0, water=1250 if off % 3 else 750)
    db.commit()
    db.close()


def write_storage(dark, onboarding_complete, nav_state, plus=True):
    os.makedirs(AS_DIR, exist_ok=True)
    state = {
        'goals': {'calories': 2200, 'protein': 150, 'carbs': 240, 'fat': 70, 'water': 2500},
        'waterUnit': 'ml', 'weightUnit': 'lb', 'accent': '#16A34A', 'appIcon': 'default',
        'plusActive': plus, 'darkMode': dark, 'onboardingComplete': onboarding_complete,
        'profile': {'sex': 'male', 'birthYear': 1996, 'heightCm': 180, 'weightKg': 78, 'targetWeightKg': 74, 'goalDirection': 'lose'},
        'account': {'provider': 'guest'},
        'reminders': {'enabled': False, 'meals': True, 'water': True, 'streak': True},
    }
    manifest = {
        'plately-settings': json.dumps({'state': state, 'version': 0}),
        'evoeat.dev.screenshot': '1',
    }
    if nav_state is not None:
        manifest['evoeat.dev.navState'] = json.dumps(nav_state)
    with open(os.path.join(AS_DIR, 'manifest.json'), 'w') as f:
        json.dump(manifest, f)


def tabs(index):
    return {'name': 'Tabs', 'state': {'index': index, 'routes': [{'name': 'Home'}, {'name': 'Insights'}, {'name': 'History'}, {'name': 'Settings'}]}}


def nav(*routes):
    return {'index': len(routes) - 1, 'routes': list(routes)}


YESTERDAY = (TODAY - datetime.timedelta(days=1)).isoformat()

SHOTS = [
    # name, dark, onboarding_complete, nav_state
    ('01-today', False, True, nav(tabs(0))),
    ('02-insights', False, True, nav(tabs(1))),
    ('03-history', False, True, nav(tabs(2))),
    ('04-day', False, True, nav(tabs(2), {'name': 'DayDetail', 'params': {'day': YESTERDAY}})),
    ('05-settings', False, True, nav(tabs(3))),
    ('06-plus', False, True, nav(tabs(3), {'name': 'PlatelyPlus'})),
    ('07-achievements', False, True, nav(tabs(0), {'name': 'Achievements'})),
    ('08-onboarding', False, False, None),
    ('09-today-dark', True, True, nav(tabs(0))),
    ('10-insights-dark', True, True, nav(tabs(1))),
    ('11-appearance-dark', True, True, nav(tabs(3), {'name': 'Appearance'})),
]


def sim(*args):
    return subprocess.run(['xcrun', 'simctl', *args], capture_output=True, text=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    seed_db()
    for name, dark, done, state in SHOTS:
        if ONLY and name not in ONLY:
            continue
        sim('terminate', UDID, BUNDLE)
        write_storage(dark, done, state)
        time.sleep(1)
        r = sim('launch', UDID, BUNDLE, '--initialUrl', 'http://localhost:8081')
        if r.returncode != 0:
            print('launch failed', r.stderr)
            continue
        time.sleep(22)
        path = os.path.join(OUT, f'{name}.png')
        sim('io', UDID, 'screenshot', path)
        print('captured', path)
    sim('terminate', UDID, BUNDLE)


if __name__ == '__main__':
    main()

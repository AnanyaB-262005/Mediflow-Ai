from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

IST_TZ = ZoneInfo('Asia/Kolkata')


def get_ist_now():
    return datetime.now(IST_TZ)


def get_ist_today():
    return get_ist_now().strftime('%Y-%m-%d')


def get_ist_time_hhmm():
    return get_ist_now().strftime('%H:%M')


def add_days_ist(days: int, base_date: str | None = None) -> str:
    if base_date:
        dt = datetime.strptime(base_date, '%Y-%m-%d')
    else:
        dt = get_ist_now().replace(tzinfo=None)
    return (dt + timedelta(days=days)).strftime('%Y-%m-%d')


def is_past_slot_ist(date_str: str, time_str: str | None = None) -> bool:
    today = get_ist_today()
    if date_str < today:
        return True
    if date_str == today and time_str:
        return time_str <= get_ist_time_hhmm()
    return False

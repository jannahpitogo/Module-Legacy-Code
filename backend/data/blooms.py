import datetime

from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from data.connection import db_cursor
from data.users import User


@dataclass
class Bloom:
    id: int
    sender: User
    content: str
    sent_timestamp: datetime.datetime
    rebloom_of: Optional[int] = None
    original_sender: Optional[str] = None
    original_sent_timestamp: Optional[datetime.datetime] = None
    rebloom_count: int = 0


def _bloom_from_row(row) -> Bloom:
    (
        bloom_id,
        sender_username,
        content,
        timestamp,
        rebloom_of,
        original_sender,
        original_sent_timestamp,
        rebloom_count,
    ) = row
    return Bloom(
        id=bloom_id,
        sender=sender_username,
        content=content,
        sent_timestamp=timestamp,
        rebloom_of=rebloom_of,
        original_sender=original_sender,
        original_sent_timestamp=original_sent_timestamp,
        rebloom_count=rebloom_count or 0,
    )


def add_bloom(*, sender: User, content: str) -> Bloom:
    hashtags = [word[1:] for word in content.split(" ") if word.startswith("#")]

    timestamp = datetime.datetime.now(tz=datetime.UTC)
    bloom_id = int(timestamp.timestamp() * 1000000)
    with db_cursor() as cur:
        cur.execute(
            "INSERT INTO blooms (id, sender_id, content, send_timestamp) VALUES (%(bloom_id)s, %(sender_id)s, %(content)s, %(timestamp)s)",
            dict(
                bloom_id=bloom_id,
                sender_id=sender.id,
                content=content,
                timestamp=timestamp,
            ),
        )
        for hashtag in hashtags:
            cur.execute(
                "INSERT INTO hashtags (hashtag, bloom_id) VALUES (%(hashtag)s, %(bloom_id)s)",
                dict(hashtag=hashtag, bloom_id=bloom_id),
            )

    return Bloom(
        id=bloom_id,
        sender=sender.username,
        content=content,
        sent_timestamp=timestamp,
    )


def add_rebloom(*, sender: User, original_bloom: Bloom) -> Optional[Bloom]:

    with db_cursor() as cur:
        cur.execute(
            """
            SELECT 1
            FROM reblooms
            INNER JOIN blooms ON blooms.id = reblooms.rebloom_id
            WHERE reblooms.original_bloom_id = %s
              AND blooms.sender_id = %s
            LIMIT 1
            """,
            (original_bloom.id, sender.id),
        )
        if cur.fetchone() is not None:
            return None

    rebloom = add_bloom(sender=sender, content=original_bloom.content)

    with db_cursor() as cur:
        cur.execute(
            "INSERT INTO reblooms (rebloom_id, original_bloom_id) VALUES (%(rebloom_id)s, %(original_bloom_id)s)",
            dict(rebloom_id=rebloom.id, original_bloom_id=original_bloom.id),
        )

    return get_bloom(rebloom.id)


def _bloom_select_clause() -> str:
    return """
        blooms.id,
        users.username,
        blooms.content,
        blooms.send_timestamp,
        reblooms.original_bloom_id,
        original_users.username,
        original_bloom.send_timestamp,
        COALESCE(rebloom_counts.rebloom_count, 0)
    """


def _bloom_from_clause() -> str:
    return """
        FROM blooms
        INNER JOIN users ON users.id = blooms.sender_id
        LEFT JOIN reblooms ON reblooms.rebloom_id = blooms.id
        LEFT JOIN blooms AS original_bloom ON original_bloom.id = reblooms.original_bloom_id
        LEFT JOIN users AS original_users ON original_users.id = original_bloom.sender_id
        LEFT JOIN (
            SELECT original_bloom_id, COUNT(*) AS rebloom_count
            FROM reblooms
            GROUP BY original_bloom_id
        ) AS rebloom_counts
            ON rebloom_counts.original_bloom_id = COALESCE(reblooms.original_bloom_id, blooms.id)
    """


def get_blooms_for_user(
    username: str, *, before: Optional[int] = None, limit: Optional[int] = None
) -> List[Bloom]:
    with db_cursor() as cur:
        kwargs = {
            "sender_username": username,
        }
        if before is not None:
            before_clause = "AND blooms.send_timestamp < %(before_limit)s"
            kwargs["before_limit"] = before
        else:
            before_clause = ""

        limit_clause = make_limit_clause(limit, kwargs)

        cur.execute(
            f"""SELECT
              {_bloom_select_clause()}
            {_bloom_from_clause()}
            WHERE
              users.username = %(sender_username)s
              {before_clause}
            ORDER BY blooms.send_timestamp DESC
            {limit_clause}
            """,
            kwargs,
        )
        rows = cur.fetchall()
        return [_bloom_from_row(row) for row in rows]


def get_bloom(bloom_id: int) -> Optional[Bloom]:
    with db_cursor() as cur:
        cur.execute(
            f"SELECT {_bloom_select_clause()} {_bloom_from_clause()} WHERE blooms.id = %s",
            (bloom_id,),
        )
        row = cur.fetchone()
        if row is None:
            return None
        return _bloom_from_row(row)


def get_blooms_with_hashtag(
    hashtag_without_leading_hash: str, *, limit: int = None
) -> List[Bloom]:
    kwargs = {
        "hashtag_without_leading_hash": hashtag_without_leading_hash,
    }
    limit_clause = make_limit_clause(limit, kwargs)
    with db_cursor() as cur:
        cur.execute(
            f"""SELECT
              {_bloom_select_clause()}
            {_bloom_from_clause()}
            INNER JOIN hashtags ON blooms.id = hashtags.bloom_id
            WHERE
              hashtag = %(hashtag_without_leading_hash)s
            ORDER BY blooms.send_timestamp DESC
            {limit_clause}
            """,
            kwargs,
        )
        rows = cur.fetchall()
        return [_bloom_from_row(row) for row in rows]


def make_limit_clause(limit: Optional[int], kwargs: Dict[Any, Any]) -> str:
    if limit is not None:
        limit_clause = "LIMIT %(limit)s"
        kwargs["limit"] = limit
    else:
        limit_clause = ""
    return limit_clause

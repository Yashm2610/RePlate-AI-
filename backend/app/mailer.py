"""Pluggable outbound email.

``MAIL_BACKEND`` selects the transport:

* ``console`` (default): logs the message; useful in development.
* ``file``: writes each message as an ``.eml`` file to ``MAIL_FILE_DIR``.
* ``smtp``: any SMTP server (Mailpit/MailHog locally, or a provider's SMTP relay).
* ``memory``: keeps messages in :data:`SENT_MESSAGES` (tests only).

Sending never raises into request handlers: auth flows must not fail because
mail is down. Failures are logged and reported to the caller as ``False``.
"""
from __future__ import annotations

import datetime as dt
import logging
import smtplib
import uuid
from dataclasses import dataclass
from email.message import EmailMessage
from pathlib import Path

from .config import settings

logger = logging.getLogger("replate.mail")


@dataclass(frozen=True)
class OutgoingMail:
    to: str
    subject: str
    body: str


SENT_MESSAGES: list[OutgoingMail] = []


def _build(mail: OutgoingMail) -> EmailMessage:
    msg = EmailMessage()
    msg["From"] = settings.mail_from
    msg["To"] = mail.to
    msg["Subject"] = mail.subject
    msg["Message-ID"] = f"<{uuid.uuid4().hex}@replate>"
    # Plain 7/8-bit text keeps links intact in .eml files and logs (quoted-printable
    # would wrap long tokens). Our lines stay far below SMTP's 998-character limit.
    msg.set_content(mail.body, cte="7bit" if mail.body.isascii() else "8bit")
    return msg


def send_mail(to: str, subject: str, body: str) -> bool:
    mail = OutgoingMail(to=to, subject=subject, body=body)
    backend = settings.mail_backend
    try:
        if backend == "memory":
            SENT_MESSAGES.append(mail)
        elif backend == "console":
            logger.info("Email (console backend) to=%s subject=%s\n%s", to, subject, body)
        elif backend == "file":
            directory = Path(settings.mail_file_dir)
            directory.mkdir(parents=True, exist_ok=True)
            stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%S")
            (directory / f"{stamp}-{uuid.uuid4().hex[:8]}.eml").write_bytes(bytes(_build(mail)))
        elif backend == "smtp":
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
                if settings.smtp_starttls:
                    smtp.starttls()
                if settings.smtp_username:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(_build(mail))
        return True
    except Exception:  # noqa: BLE001 - mail must never break the request
        logger.exception("Failed to send email via %s backend (subject=%s)", backend, subject)
        return False

"""Errors raised by the services. main.py turns them into HTTP responses."""


class NotFoundError(Exception):
    """The record doesn't exist, or the user may not see it (another volunteer's record). Becomes a 404."""


class PermissionDeniedError(Exception):
    """The user's role doesn't allow this action (e.g. a volunteer deleting). Becomes a 403."""


class AuthenticationError(Exception):
    """Wrong login, or a missing / invalid / expired token, or an inactive user. Becomes a 401."""

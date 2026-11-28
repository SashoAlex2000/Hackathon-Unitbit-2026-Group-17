"""Errors raised by the services. main.py turns them into HTTP responses."""


class NotFoundError(Exception):
    """The record doesn't exist (or, from step 5, the user may not see it). Becomes a 404."""

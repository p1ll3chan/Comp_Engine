"""Custom exception types for engine-level error handling."""


class CompSimError(Exception):
    """Base exception for framework errors."""


class EngineNotFoundError(CompSimError):
    """Raised when a requested solver engine is not registered."""


class AdapterImportError(CompSimError):
    """Raised when external solver adapters cannot be loaded."""


class ValidationError(CompSimError):
    """Raised when simulation input data is invalid."""

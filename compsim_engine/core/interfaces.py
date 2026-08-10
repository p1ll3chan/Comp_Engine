"""Abstract interfaces for scalable module implementations."""

from __future__ import annotations

from abc import ABC, abstractmethod

from .models import SimulationRequest, SimulationResult, SolverMetadata


class BaseEngine(ABC):
    """Base contract for any computational engine module."""

    @property
    @abstractmethod
    def metadata(self) -> SolverMetadata:
        raise NotImplementedError

    @abstractmethod
    def run(self, request: SimulationRequest) -> SimulationResult:
        raise NotImplementedError


class CoupledEngine(ABC):
    """Interface for future multi-physics coupled solve workflows."""

    @abstractmethod
    def initialize(self) -> None:
        raise NotImplementedError

    @abstractmethod
    def iterate(self) -> None:
        raise NotImplementedError

    @abstractmethod
    def finalize(self) -> SimulationResult:
        raise NotImplementedError

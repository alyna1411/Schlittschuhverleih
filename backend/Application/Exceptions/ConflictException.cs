namespace backend.Application.Exceptions;

// Fachliche Konflikte bei der Durchführung eines Anwendungsfalls melden
public sealed class ConflictException : Exception
{
    public ConflictException(string message)
        : base(message)
    {
    }
}
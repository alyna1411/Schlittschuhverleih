namespace backend.Application.Exceptions;

// Fachliche Validierungsfehler innerhalb der Anwendung melden
public sealed class ApplicationValidationException : Exception
{
    public ApplicationValidationException(string message)
        : base(message)
    {
    }
}
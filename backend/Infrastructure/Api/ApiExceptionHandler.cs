using backend.Application.Exceptions;
using backend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace backend.Infrastructure.Api;

public sealed class ApiExceptionHandler : IExceptionHandler
{
    private readonly IProblemDetailsService _problemDetailsService;
    private readonly ILogger<ApiExceptionHandler> _logger;

    public ApiExceptionHandler(
        IProblemDetailsService problemDetailsService,
        ILogger<ApiExceptionHandler> logger)
    {
        _problemDetailsService = problemDetailsService;
        _logger = logger;
    }

    // Exceptions zentral verarbeiten und standardisierte HTTP-Fehlerantworten erzeugen
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        // Technische Konflikte bei konkurrierenden Datenbankzugriffen erkennen
        bool databaseConflict =
            DatabaseConflictDetector.IsConflict(exception);

        // Fachliche Fehler und Datenbankkonflikte von unerwarteten Fehlern unterscheiden
        var (statusCode, title, detail) = exception switch
        {
            ApplicationValidationException validationException => (
                StatusCodes.Status400BadRequest,
                "Ungültige Eingabedaten",
                validationException.Message),

            ConflictException conflictException => (
                StatusCodes.Status409Conflict,
                "Konflikt bei der Verarbeitung",
                conflictException.Message),

            _ when databaseConflict => (
                StatusCodes.Status409Conflict,
                "Konflikt bei der Verarbeitung",
                "Die Datenbank wird gerade durch einen anderen Vorgang " +
                "verwendet oder die Daten wurden zwischenzeitlich geändert. " +
                "Bitte aktualisiere die Anzeige und versuche es erneut."),

            _ => (
                StatusCodes.Status500InternalServerError,
                "Serverfehler",
                "Ein unerwarteter Serverfehler ist aufgetreten.")
        };

        // Unerwartete technische Fehler serverseitig protokollieren
        if (statusCode == StatusCodes.Status500InternalServerError)
        {
            _logger.LogError(
                exception,
                "Unerwarteter Serverfehler. Trace-ID: {TraceId}",
                httpContext.TraceIdentifier);
        }
        else if (databaseConflict)
        {
            // Konkurrierende Datenbankzugriffe als technische Warnung protokollieren
            _logger.LogWarning(
                exception,
                "Konkurrierender Datenbankzugriff. Trace-ID: {TraceId}",
                httpContext.TraceIdentifier);
        }

        // Standardisierte Fehlerantwort mit Referenz zur serverseitigen Anfrage erstellen
        var problem = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = detail,
            Instance = httpContext.Request.Path.Value
        };

        problem.Extensions["traceId"] = httpContext.TraceIdentifier;

        // HTTP-Statuscode der tatsächlichen Antwort setzen
        httpContext.Response.StatusCode = statusCode;

        // Fehlerantwort über die integrierte ProblemDetails-Unterstützung ausgeben
        bool written = await _problemDetailsService.TryWriteAsync(
            new ProblemDetailsContext
            {
                HttpContext = httpContext,
                ProblemDetails = problem
            });

        // Einheitliche JSON-Fehlerantwort auch bei nicht unterstütztem Accept-Header sicherstellen
        if (!written)
        {
            await httpContext.Response.WriteAsJsonAsync(
                problem,
                options: null,
                contentType: "application/problem+json",
                cancellationToken: cancellationToken);
        }

        return true;
    }
}
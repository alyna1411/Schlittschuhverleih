using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using backend.Application.Interfaces;
using backend.Infrastructure.Api;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Backend.Tests.IntegrationTests;

// Integrationstests für die zentrale API-Fehlerbehandlung
public class ApiExceptionHandlerTests
{
    // Technische Exceptions unabhängig vom Typ und Accept-Header sicher behandeln
    [Theory]
    [InlineData(false, "application/json")]
    [InlineData(true, "application/json")]
    [InlineData(true, "application/xml")]
    public async Task GetStorage_ShouldHandleUnexpectedException(
        bool invalidOperation,
        string accept)
    {
        const string internalMessage = "Interner technischer Testfehler";

        Exception exception = invalidOperation
            ? new InvalidOperationException(internalMessage)
            : new ArgumentException(internalMessage);

        var logger = new RecordingLogger();

        using var factory = new TestWebApplicationFactory();

        // Technischen Fehler ausschließlich in der isolierten Testanwendung simulieren
        using var testFactory = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<IStorageRepository>();
                services.AddScoped<IStorageRepository>(_ => throw exception);

                services.RemoveAll<ILogger<ApiExceptionHandler>>();
                services.AddSingleton<ILogger<ApiExceptionHandler>>(logger);
            });
        });

        using var client = testFactory.CreateClient();
        client.DefaultRequestHeaders.Accept.ParseAdd(accept);

        // Regulären API-Endpunkt aufrufen und zentrale Fehlerantwort überprüfen
        using var response = await client.GetAsync("/api/storage");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal(
            "application/problem+json",
            response.Content.Headers.ContentType?.MediaType);

        var body = await response.Content.ReadAsStringAsync();
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(500, problem.Status);
        Assert.Equal("Serverfehler", problem.Title);
        Assert.Equal(
            "Ein unerwarteter Serverfehler ist aufgetreten.",
            problem.Detail);
        Assert.Equal("/api/storage", problem.Instance);
        Assert.True(problem.Extensions.ContainsKey("traceId"));
        Assert.False(string.IsNullOrWhiteSpace(
            problem.Extensions["traceId"]?.ToString()));

        // Interne Exception-Details nicht an den Client weitergeben
        Assert.DoesNotContain(internalMessage, body);
        Assert.DoesNotContain(exception.GetType().FullName!, body);

        // Technischen Fehler einschließlich Originalexception serverseitig protokollieren
        Assert.Contains(logger.Entries, entry =>
            entry.Level == LogLevel.Error &&
            ReferenceEquals(entry.Exception, exception));
    }

    // Logeinträge des ExceptionHandlers ohne zusätzliche Testbibliothek erfassen
    private sealed class RecordingLogger : ILogger<ApiExceptionHandler>
    {
        public ConcurrentQueue<(LogLevel Level, Exception? Exception)> Entries
            { get; } = new();

        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            Entries.Enqueue((logLevel, exception));
        }
    }
}
using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using backend.Application.Interfaces;
using backend.Infrastructure.Api;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Backend.Tests.IntegrationTests;

// Integrationstests für die zentrale API-Fehlerbehandlung
public class ApiExceptionHandlerTests
{
    private const string InternalMessage =
        "Interner technischer Testfehler";

    private const string ServerErrorDetail =
        "Ein unerwarteter Serverfehler ist aufgetreten.";

    private const string DatabaseConflictDetail =
        "Die Datenbank wird gerade durch einen anderen Vorgang " +
        "verwendet oder die Daten wurden zwischenzeitlich geändert. " +
        "Bitte aktualisiere die Anzeige und versuche es erneut.";

    // Technische Exceptions unabhängig vom Typ und Accept-Header sicher behandeln
    [Theory]
    [InlineData(false, "application/json")]
    [InlineData(true, "application/json")]
    [InlineData(true, "application/xml")]
    public async Task GetStorage_ShouldHandleUnexpectedException(
        bool invalidOperation,
        string accept)
    {
        Exception exception = invalidOperation
            ? new InvalidOperationException(InternalMessage)
            : new ArgumentException(InternalMessage);

        await AssertExceptionResponseAsync(
            exception,
            accept,
            HttpStatusCode.InternalServerError,
            "Serverfehler",
            ServerErrorDetail,
            LogLevel.Error);
    }

    // Blockierte und gesperrte Datenbankzugriffe als Konflikt behandeln
    [Theory]
    [InlineData(5)]
    [InlineData(6)]
    public async Task GetStorage_ShouldHandleSqliteLockConflict(
        int errorCode)
    {
        var exception = new SqliteException(
            InternalMessage, errorCode);

        await AssertExceptionResponseAsync(
            exception,
            "application/json",
            HttpStatusCode.Conflict,
            "Konflikt bei der Verarbeitung",
            DatabaseConflictDetail,
            LogLevel.Warning);
    }

    // SQLite-Konflikte innerhalb verschachtelter Exceptions erkennen
    [Fact]
    public async Task GetStorage_ShouldHandleNestedDatabaseConflict()
    {
        var sqliteException = new SqliteException(
            InternalMessage, 5);

        var updateException = new DbUpdateException(
            InternalMessage, sqliteException);

        var exception = new InvalidOperationException(
            InternalMessage, updateException);

        await AssertExceptionResponseAsync(
            exception,
            "application/json",
            HttpStatusCode.Conflict,
            "Konflikt bei der Verarbeitung",
            DatabaseConflictDetail,
            LogLevel.Warning);
    }

    // Konkurrierende EF-Core-Änderungen kontrolliert behandeln
    [Fact]
    public async Task GetStorage_ShouldHandleConcurrencyException()
    {
        var exception = new DbUpdateConcurrencyException(
            InternalMessage);

        await AssertExceptionResponseAsync(
            exception,
            "application/json",
            HttpStatusCode.Conflict,
            "Konflikt bei der Verarbeitung",
            DatabaseConflictDetail,
            LogLevel.Warning);
    }

    // Sonstige Datenbankfehler weiterhin als technische Fehler behandeln
    [Fact]
    public async Task GetStorage_ShouldHandleUnexpectedDatabaseException()
    {
        var sqliteException = new SqliteException(
            InternalMessage, 19);

        var exception = new DbUpdateException(
            InternalMessage, sqliteException);

        await AssertExceptionResponseAsync(
            exception,
            "application/json",
            HttpStatusCode.InternalServerError,
            "Serverfehler",
            ServerErrorDetail,
            LogLevel.Error);
    }

    // Standardisierte Fehlerantwort und serverseitige Protokollierung überprüfen
    private static async Task AssertExceptionResponseAsync(
        Exception exception,
        string accept,
        HttpStatusCode expectedStatus,
        string expectedTitle,
        string expectedDetail,
        LogLevel expectedLogLevel)
    {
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

        Assert.Equal(expectedStatus, response.StatusCode);

        Assert.Equal(
            "application/problem+json",
            response.Content.Headers.ContentType?.MediaType);

        var body = await response.Content.ReadAsStringAsync();

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal((int)expectedStatus, problem.Status);
        Assert.Equal(expectedTitle, problem.Title);
        Assert.Equal(expectedDetail, problem.Detail);
        Assert.Equal("/api/storage", problem.Instance);
        Assert.True(problem.Extensions.ContainsKey("traceId"));

        Assert.False(string.IsNullOrWhiteSpace(
            problem.Extensions["traceId"]?.ToString()));

        // Interne Exception-Details nicht an den Client weitergeben
        Assert.DoesNotContain(InternalMessage, body);

        Exception? current = exception;

        while (current is not null)
        {
            Assert.DoesNotContain(
                current.GetType().FullName!, body);

            current = current.InnerException;
        }

        // Technischen Fehler einschließlich Originalexception protokollieren
        Assert.Contains(logger.Entries, entry =>
            entry.Level == expectedLogLevel &&
            ReferenceEquals(entry.Exception, exception));

        // Konflikte dürfen nicht zusätzlich als unerwartete Serverfehler erscheinen
        if (expectedLogLevel == LogLevel.Warning)
        {
            Assert.DoesNotContain(logger.Entries, entry =>
                entry.Level == LogLevel.Error);
        }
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
using backend.Application.Interfaces;
using backend.Application.Services;
using backend.Infrastructure.Api;
using backend.Infrastructure.Persistence;
using backend.Infrastructure.Persistence.Seed;
using backend.Infrastructure.Repositories;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Datenbankverbindung aus der Anwendungskonfiguration laden
var connectionString = builder.Configuration
    .GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Datenbankverbindung fehlt.");

// Datenbankpfad unabhängig vom aktuellen Arbeitsverzeichnis ermitteln
var connectionStringBuilder =
    new SqliteConnectionStringBuilder(connectionString);

var databasePath = Path.GetFullPath(
    Path.Combine(
        builder.Environment.ContentRootPath,
        connectionStringBuilder.DataSource));

// Datenbankverzeichnis bei Bedarf erstellen
Directory.CreateDirectory(Path.GetDirectoryName(databasePath)!);

// Absoluten Datenbankpfad unter Beibehaltung der Verbindungseinstellungen setzen
connectionStringBuilder.DataSource = databasePath;

// DbContext mit SQLite registrieren
builder.Services.AddDbContext<SkateDbContext>(options =>
    options.UseSqlite(connectionStringBuilder.ToString()));

// Services und Repositories registrieren
builder.Services.AddScoped<SkateService>();
builder.Services.AddScoped<RentalService>();
builder.Services.AddScoped<StorageService>();
builder.Services.AddScoped<ISkateRepository, SkateRepository>();
builder.Services.AddScoped<IRentalRepository, RentalRepository>();
builder.Services.AddScoped<IStorageRepository, StorageRepository>();
builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();

// Controllers für REST-API registrieren
builder.Services.AddControllers();

// Zentrale Fehlerbehandlung und standardisierte ProblemDetails-Antworten registrieren
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();

// OpenAPI-Beschreibung für die Entwicklung bereitstellen
builder.Services.AddOpenApi();

var app = builder.Build();

// Zentrale Fehlerbehandlung für eingehende HTTP-Anfragen aktivieren
app.UseExceptionHandler();

// Datenbankmigrationen beim Anwendungsstart anwenden
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider
        .GetRequiredService<SkateDbContext>();

    await db.Database.MigrateAsync();

    // Lagerorte initialisieren
    await StorageLocationSeeder.SeedAsync(db);
}

// OpenAPI in der Entwicklungsumgebung aktivieren
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

// REST-API-Endpunkte registrieren
app.MapControllers();

// Anwendung starten
app.Run();

// Integrationstests zugänglich machen
public partial class Program { }
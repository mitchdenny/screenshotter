#:sdk Aspire.AppHost.Sdk@13.1.0-pr.13231.g76e6c960
#:package Aspire.Hosting.JavaScript@13.1.0-pr.13231.g76e6c960
#:package Aspire.Hosting.Python@13.1.0-pr.13231.g76e6c960
#:package Aspire.Hosting.Redis@13.1.0-pr.13231.g76e6c960
#:package Aspire.Hosting.Docker@13.1.0-pr.13231.g76e6c960


var builder = DistributedApplication.CreateBuilder(args);

builder.AddDockerComposeEnvironment("docker");

var cache = builder.AddRedis("cache");

var app = builder.AddUvicornApp("app", "./app", "main:app")
    .WithUv()
    .WithExternalHttpEndpoints()
    .WithReference(cache)
    .WaitFor(cache)
    .WithHttpHealthCheck("/health");

var frontend = builder.AddViteApp("frontend", "./frontend")
    .WithReference(app)
    .WaitFor(app);

app.PublishWithContainerFiles(frontend, "./static");

var playwright = builder.AddDockerfile("playwright", "./playwright")
    .WithHttpEndpoint(targetPort: 3000)
    .WithReference(frontend)
    .WaitFor(frontend);

builder.Build().Run();

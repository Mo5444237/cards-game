import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module';
import { CorrelationIdInterceptor } from './common/interceptors';

async function bootstrap() {
  const certPath =
    process.env.HTTPS_CERT_PATH ||
    path.join(__dirname, '..', 'keys', 'leaderboard-cert.pem');
  const keyPath =
    process.env.HTTPS_KEY_PATH ||
    path.join(__dirname, '..', 'keys', 'leaderboard-key.pem');

  const httpsOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };

  const app = await NestFactory.create(AppModule, {
    httpsOptions,
  });
  const logger = new Logger('Bootstrap');

  app.useGlobalInterceptors(new CorrelationIdInterceptor());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.enableCors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
  });

  const config = new DocumentBuilder()
    .setTitle('Leaderboard Service')
    .setDescription('Player rankings and stats')
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('leaderboard', 'Player rankings and statistics')
    .addTag('ingest', 'Internal match result ingestion')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api-docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const port = process.env.PORT || 3004;
  await app.listen(port);

  logger.log(
    `Leaderboard Service is running on: https://localhost:${port}`,
  );
  logger.log(`Health check available at: https://localhost:${port}/health`);
  logger.log(
    `API Documentation (Swagger UI): https://localhost:${port}/api-docs`,
  );
}

bootstrap();

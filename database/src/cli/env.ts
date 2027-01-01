export const databaseUrl = (): string => {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is not set. Copy .env.example to .env, or export it.');
    process.exit(1);
  }
  return url;
};

// Clerk -> Convex JWT auth. In Clerk, create a JWT template named "convex"
// and set CLERK_JWT_ISSUER_DOMAIN in the Convex environment.
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};

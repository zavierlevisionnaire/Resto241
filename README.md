# RESTO241 🇬🇦
**La commande au bout des doigts.**

Plateforme gabonaise de menu QR, commande à table et gestion restaurant.

## Fonctionnalités implémentées dans le dépôt
- Landing page responsive de présentation
- Menu dynamique connecté à Supabase (restaurants, catégories, plats)
- Panier mobile, quantités et total calculé en FCFA
- Envoi de commande via API server-side et fonction SQL (les prix sont recalculés depuis la base)
- Espace restaurateur: connexion, catégories, ajout de plats, activation/désactivation, création de tables et QR codes imprimables
- Écran cuisine: connexion, commandes en direct, statuts, lecture vocale
- RLS et règles de séparation des restaurants

## Technologies
Next.js App Router, React, TypeScript, Tailwind CSS, Supabase Auth + PostgreSQL + Realtime.

## Configuration
1. Créer un **projet Supabase dédié à RESTO241** (ne pas réutiliser un projet d'une autre application).
2. Dans Supabase SQL Editor, exécuter le script `supabase/schema.sql`.
3. Dans Supabase Settings / API, récupérer Project URL et anon/public key.
4. Créer localement `.env.local` avec:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
   ```
5. Installer et lancer:
   ```bash
   npm install
   npm run dev
   ```
6. Pour la mise en ligne, connecter le dépôt GitHub à Vercel et ajouter les deux variables d'environnement dans Project Settings > Environment Variables, puis lancer un déploiement.

## Préparer le premier établissement
Les établissements, tables, catégories et plats sont créés dans la base. Le premier restaurant et son propriétaire doivent être créés depuis Supabase (admin) en attendant la création d'un onboarding sécurisé:
- Ajouter le restaurant dans `restaurants` avec un slug unique.
- Créer un utilisateur via Supabase Auth.
- Ajouter son profil dans `restaurant_staff` avec son `restaurant_id` et role `owner`.
- Ajouter des catégories et des produits (prix en FCFA).
- Ajouter des tables et QR codes depuis l'espace partenaire.

## Points à réaliser avant ouverture publique
- Déploiement Vercel et domaine final
- Configurer Supabase et créer les données de test
- Activer Realtime sur la table orders (Database > Publications)
- Tests fonctionnels/permissions sur plusieurs comptes restaurants
- Ajouter protection anti-spam/limitation de requêtes au endpoint public
- Vérifier et ajuster policies RLS avec tests en environnement isolé
- Intégration Mobile Money via un fournisseur agréé, avec webhooks de confirmation (aucun paiement réel activé)
- Validation de la build et tests sur téléphone

**Ne pas publier de clés Supabase service-role côté navigateur.** Les commandes publiques passent par la RPC SQL sécurisée et les prix sont recalculés côté base.

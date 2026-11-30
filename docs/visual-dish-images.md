# Visual meal catalog source and asset handling

The files under `src/assets/dish-photos/` are original synthetic food photographs made for Rhythm using OpenAI's built-in image generation, not stock images or photos of users' meals. They are bundled with the page script, so they work even if the guest loses connection after the page opens. No network lookup, image analysis, nutrition inference, or paid asset service is needed. A catalog selection stores only its identifier, not bundled image bytes. The tile depicts a representative prepared dish to help users choose a label, not a model classification or a claim about ingredients.

The original scene was a 2×2 contact sheet generated as photo-realistic, editorial food photography on warm textured backgrounds: cooked shakshuka in a dark skillet; vegetable couscous on a cream plate; cooked falafel patties on a green plate; cooked penne with tomato sauce on a white plate. No hands, utensils, brands, text or watermark. The four photographed-style quadrants were individually cropped, resized to 384×384, stripped of metadata, encoded as WebP, and checked visually against their localized labels.

Guests can separately choose their own photo. The app never calls an image model for it, uploads it, or adds the catalog title to it. It is re-encoded with a size limit and stored with the guest's local browser journal.

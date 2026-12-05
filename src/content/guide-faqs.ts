// Copy of the faq section in aspect-ratio-guide.json for the guide's FAQPage JSON-LD.
// Kept as literals so the route head does not load the full guide; a test keeps both equal.

export const GUIDE_FAQS: readonly { question: string; answer: string }[] = [
  {
    question: "Is 1920 × 1080 the same as 16:9?",
    answer:
      "1920 × 1080 is a specific pixel resolution with a 16:9 aspect ratio. Other resolutions, including 1280 × 720, share this same ratio. An aspect ratio alone does not specify pixel dimensions.",
  },
  {
    question: "Is 4:3 or 16:9 better?",
    answer:
      "Neither ratio is universally better. Select the frame suited to your delivery platform and visual composition. Converting a 4:3 photograph to 16:9 without distortion requires cropping the top and bottom or adding padding to the sides.",
  },
  {
    question: "Can I change aspect ratio without cropping?",
    answer:
      "Yes. Adding padding or expanding the canvas changes the frame proportions while keeping the complete image intact. Non-uniform scaling (stretching) also alters the ratio without cropping, but distorts shapes.",
  },
  {
    question: "Does aspect ratio affect image quality?",
    answer:
      "Aspect ratio itself does not determine image quality. Cropping discards pixels, upscaling can reduce sharpness, and stretching distorts geometry. Those editing choices affect the result.",
  },
  {
    question: "What about video with non-square pixels?",
    answer:
      "Dividing pixel width by pixel height reflects display shape only when pixels are square, which our video calculator assumes by default. Certain legacy and anamorphic formats use non-square pixels; calculating display aspect ratio for those formats requires factoring in the pixel aspect ratio.",
  },
  {
    question: "How do you calculate the aspect ratio of an image?",
    answer:
      "Find the greatest common divisor (GCD) of the image’s pixel width and height, then divide both numbers by that GCD. For example, a 1080 × 1350 photo has a GCD of 270, giving 1080 ÷ 270 = 4 and 1350 ÷ 270 = 5, or a 4:5 aspect ratio. Dividing width by height (1080 ÷ 1350 = 0.8) gives the decimal form.",
  },
];
